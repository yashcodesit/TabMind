import "./background.js";
import { changeGroups, undoKey } from "./services/grouping.js";
import { eligibleTab, readPage, allSites } from "./services/tabService.js";
import { restoreSleeping, recoverFailedRead } from "./services/restore.js";
import { beginRead, endRead, forget, forgetAll, cachedMetadata, saveMetadata } from "./services/metadataCache.js";

// Work continues when the toolbar popup closes. No browsing data goes to disk.
const pending = new Map();
const running = new Set();

function enqueue(id) {
  if (!pending.has(id)) pending.set(id, []);
  const result = new Promise(resolve => pending.get(id).push(resolve));
  pump();
  return result;
}

function pump() {
  for (const [id, waiters] of pending) {
    if (running.size >= 4) break;
    if (running.has(id)) continue;
    pending.delete(id);
    running.add(id);
    scan(id).catch(() => ({ state: "Unavailable" })).then(result => {
      endRead(id);
      for (const resolve of waiters) resolve(result);
      running.delete(id);
      pump();
    });
  }
}

async function scan(id) {
  const current = beginRead(id);
  const raw = await chrome.tabs.get(id);
  const tab = eligibleTab(raw);
  if (!tab) return { state: "Unavailable" };
  if (raw.frozen || raw.discarded) return suspended(raw, tab, current);
  let result = await readPage(tab);
  if (tab.available && ["Unavailable", "No response", "Navigating", "Timed out"].includes(result.state)) {
    // A newly committed document or renderer can be briefly unreachable.
    await new Promise(resolve => setTimeout(resolve, 450));
    const updated = await chrome.tabs.get(id);
    if (updated.discarded || updated.frozen) return suspended(updated, tab, current);
    const latest = eligibleTab(updated);
    if (latest?.available && latest.address === tab.address) result = await readPage(latest);
  }
  if (!current()) return { state: "Navigating" };
  if (result.state === "Extracted") {
    await saveMetadata(raw, result, current).catch(() => {});
    if (!current()) return { state: "Navigating" };
  } else if (["Paused", "No metadata", "Restricted", "Title only"].includes(result.state)) {
    await forget(id).catch(() => {});
  }
  return result;
}

async function suspended(raw, tab, current) {
  const cached = await cachedMetadata(raw, tab.site);
  if (!current()) return { state: "Navigating" };
  return cached ?? { state: raw.discarded ? "Sleeping" : "Frozen" };
}

async function automatic(id) {
  const raw = await chrome.tabs.get(id).catch(() => null);
  const tab = raw && eligibleTab(raw);
  if (tab?.available && !raw.frozen && await chrome.permissions.contains({ origins: [tab.site] })) await enqueue(id);
}
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.url || change.pinned || (change.status === "loading" && !tab.discarded)) forget(id);
  if (tab.status === "complete" && (change.status || change.url || change.title || change.pinned === false || change.frozen === false)) automatic(id);
});
chrome.tabs.onActivated.addListener(({ tabId }) => automatic(tabId));
chrome.tabs.onRemoved.addListener(id => forget(id));
chrome.windows?.onRemoved.addListener(id => chrome.storage.session.remove(undoKey(id)));
chrome.tabs.onReplaced.addListener((added, removed) => {
  forget(removed);
  automatic(added);
});
chrome.permissions.onRemoved.addListener(forgetAll);

async function scanOpenTabs() {
  for (const tab of await chrome.tabs.query({})) {
    const page = eligibleTab(tab);
    if (page?.available && !tab.frozen && await chrome.permissions.contains({ origins: [page.site] })) enqueue(tab.id);
  }
}
chrome.permissions.onAdded.addListener(scanOpenTabs);
chrome.runtime.onStartup.addListener(scanOpenTabs);
chrome.runtime.onInstalled.addListener(scanOpenTabs);

async function reloadWindow(windowId) {
  if (!await chrome.permissions.contains(allSites)) return { error: true };
  const pages = (await chrome.tabs.query({ windowId })).map(eligibleTab).filter(tab => tab?.available);
  let count = 0;
  async function next() {
    while (pages.length) {
      const tab = pages.shift();
      try {
        const result = await enqueue(tab.id);
        if (!["Extracted", "No metadata"].includes(result.state)) continue;
        const latest = await chrome.tabs.get(tab.id);
        if (latest.windowId !== windowId || latest.frozen || !eligibleTab(latest)?.available) continue;
        await chrome.tabs.reload(tab.id);
        count++;
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch { /* Closed during reload. */ }
    }
  }
  await Promise.all(Array.from({ length: 4 }, next));
  return { count };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === "GATE_CLEARED" && sender.tab && sender.frameId === 0) {
    enqueue(sender.tab.id);
    return;
  }
  if (sender.url !== chrome.runtime.getURL("popup/popup.html")) return;
  if (message.type === "APPLY_GROUPS" || message.type === "UNDO_GROUPS") {
    changeGroups(message).then(respond, () => respond({ text: "Chrome could not finish. Check your groups and retry." }));
    return true;
  }
  if (message.type === "RESTORE_SLEEPING") {
    restoreSleeping(message.windowId).then(respond, () => respond({ failed: true }));
    return true;
  }
  if (message.type === "READ_PAGE") {
    if (message.force) {
      chrome.tabs.get(message.id).then(async snapshot => {
        const result = await enqueue(message.id);
        return recoverFailedRead(snapshot, result);
      }).then(respond, () => respond({ state: "Unavailable" }));
    } else {
      enqueue(message.id).then(respond);
    }
    return true;
  }
  if (message.type === "RELOAD_WINDOW") {
    reloadWindow(message.windowId).then(respond, () => respond({ error: true }));
    return true;
  }
});
