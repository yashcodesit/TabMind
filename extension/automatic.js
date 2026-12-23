import "./background.js";
import "./updates-worker.js";
import { preferences, ready, canReload } from "./services/preferences.js";
import { autoKey, cancelAll, cancelAuto, scheduleAuto, scheduleMerge, reviewTopic } from "./services/automation.js";
import { changeGroups, undoKey } from "./services/grouping.js";
import { eligibleTab, readPage, allSites } from "./services/tabService.js";
import { restoreSleeping, recoverFailedRead } from "./services/restore.js";
import { beginRead, endRead, forget, forgetAll, purgeExpired, cachedMetadata, saveMetadata } from "./services/metadataCache.js";

// Scans and undo are session-only. Explicit user preferences persist locally.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

function backgroundRead(id) {
  if (preferences.strictPrivacy || !preferences.backgroundScan) return { state: "Title only" };
  return enqueue(id, true);
}

const pending = new Map();
const running = new Set();

function enqueue(id, background = false) {
  if (!pending.has(id)) pending.set(id, []);
  const result = new Promise(resolve => pending.get(id).push({ resolve, background }));
  pump();
  return result;
}

function pump() {
  for (const [id, waiters] of pending) {
    if (running.size >= 4) break;
    if (running.has(id)) continue;
    pending.delete(id);
    running.add(id);
    scan(id, waiters.every(item => item.background)).catch(() => ({ state: "Unavailable" })).then(result => {
      endRead(id);
      for (const { resolve } of waiters) resolve(result);
      running.delete(id);
      pump();
    });
  }
}

async function scan(id, background) {
  await ready;
  if (preferences.strictPrivacy || (background && !preferences.backgroundScan)) return { state: "Title only" };
  purgeExpired().catch(() => {});
  const current = beginRead(id);
  const raw = await chrome.tabs.get(id);
  const tab = eligibleTab(raw);
  if (!tab) return { state: "Excluded" };
  if (!current()) return { state: "Navigating" };
  if (raw.frozen || raw.discarded) return suspended(raw, tab, current);
  let result = await readPage(tab);
  if (tab.available && ["Unavailable", "No response", "Navigating", "Timed out"].includes(result.state)) {
    // A newly committed document or renderer can be briefly unreachable.
    await new Promise(resolve => setTimeout(resolve, 450));
    const updated = await chrome.tabs.get(id);
    if (!current()) return { state: "Navigating" };
    if (updated.discarded || updated.frozen) return suspended(updated, tab, current);
    const latest = eligibleTab(updated);
    if (latest?.available && latest.address === tab.address) result = await readPage(latest);
  }
  if (!current()) return { state: "Navigating" };
  if (preferences.cachePages && result.state === "Extracted") {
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
  await ready;
  if (preferences.strictPrivacy || !preferences.backgroundScan) return;
  const raw = await chrome.tabs.get(id).catch(() => null);
  const tab = raw && eligibleTab(raw);
  if (tab?.available && !raw.frozen && await chrome.permissions.contains({ origins: [tab.site] })) {
    const result = await backgroundRead(id);
    if ((preferences.autoMerge || preferences.automatic) && result.state === "Extracted") scheduleMerge(raw.windowId);
  }
}
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (tab.groupId >= 0 && (change.title || change.url || change.status === "complete")) reviewTopic(tab);
  if (change.status === "complete" || change.frozen || change.discarded ||
      (change.title && tab.status === "complete")) scheduleAuto(tab, backgroundRead);
  if (change.url || change.title || change.status === "complete" || change.frozen || change.discarded ||
      change.pinned === false) scheduleMerge(tab.windowId);
  if (change.url || change.pinned || (change.status === "loading" && !tab.discarded)) forget(id);
  if (tab.status === "complete" && (change.status || change.url || change.title || change.pinned === false || change.frozen === false)) automatic(id);
});
chrome.tabs.onCreated?.addListener(tab => scheduleMerge(tab.windowId));
chrome.tabs.onAttached?.addListener((id, info) => scheduleMerge(info.newWindowId));
chrome.tabGroups?.onUpdated?.addListener(group => scheduleMerge(group.windowId));
chrome.tabGroups?.onCreated?.addListener(group => scheduleMerge(group.windowId));
chrome.tabs.onActivated.addListener(({ tabId }) => automatic(tabId));
chrome.tabs.onRemoved.addListener(id => forget(id));
chrome.windows?.onRemoved.addListener(id => {
  cancelAuto(id);
  chrome.storage.session.remove([undoKey(id), autoKey(id)]);
});
chrome.tabs.onReplaced.addListener((added, removed) => {
  forget(removed);
  automatic(added);
});
chrome.permissions.onRemoved.addListener(() => {
  cancelAll();
  return forgetAll();
});
chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area === "session") {
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith("automation:")) continue;
      const id = Number(key.split(":")[1]);
      if (change.newValue?.paused) cancelAuto(id);
      else if (change.oldValue?.paused && change.newValue) scheduleOpenWindows(id);
    }
  }
  if (area !== "local" || !changes.preferences) return;
  cancelAll();
  scheduleOpenWindows();
  const { oldValue, newValue } = changes.preferences;
  if (newValue?.strictPrivacy || !newValue?.cachePages || !newValue?.backgroundScan ||
      JSON.stringify(oldValue?.excluded || []) !== JSON.stringify(newValue?.excluded || [])) forgetAll();
});

async function scheduleOpenWindows(windowId) {
  await ready;
  if (!preferences.autoMerge && !preferences.automatic) return;
  const seen = new Set();
  for (const tab of await chrome.tabs.query(Number.isInteger(windowId) ? { windowId } : {})) {
    if (tab.incognito || seen.has(tab.windowId) || !eligibleTab(tab)) continue;
    seen.add(tab.windowId);
    scheduleAuto(tab, backgroundRead);
  }
  for (const group of await chrome.tabGroups.query(Number.isInteger(windowId) ? { windowId } : {})) {
    seen.add(group.windowId);
  }
  for (const id of seen) scheduleMerge(id);
}
chrome.runtime.onStartup.addListener(() => scheduleOpenWindows());
chrome.runtime.onInstalled.addListener(() => scheduleOpenWindows());

async function scanOpenTabs() {
  await ready;
  if (preferences.strictPrivacy || !preferences.backgroundScan) return;
  for (const tab of await chrome.tabs.query({})) {
    const page = eligibleTab(tab);
    if (page?.available && !tab.frozen && await chrome.permissions.contains({ origins: [page.site] })) backgroundRead(tab.id);
  }
}
chrome.permissions.onAdded.addListener(scanOpenTabs);
chrome.runtime.onStartup.addListener(scanOpenTabs);
chrome.runtime.onInstalled.addListener(scanOpenTabs);

async function reloadWindow(windowId) {
  await ready;
  if (!await chrome.permissions.contains(allSites)) return { error: true };
  const pages = (await chrome.tabs.query({ windowId })).filter(tab => eligibleTab(tab)?.available);
  let count = 0;
  async function next() {
    while (pages.length) {
      const tab = pages.shift();
      try {
        const result = await enqueue(tab.id);
        if (!["Extracted", "No metadata"].includes(result.state)) continue;
        const latest = await chrome.tabs.get(tab.id);
        if (!canReload(latest) || latest.active || latest.audible || latest.highlighted || latest.windowId !== windowId || latest.frozen || latest.pendingUrl ||
            latest.url !== tab.url || !eligibleTab(latest)?.available ||
            !await chrome.permissions.contains(allSites)) continue;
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
    automatic(sender.tab.id);
    scheduleAuto(sender.tab, backgroundRead);
    return;
  }
  if (sender.url !== chrome.runtime.getURL("popup/popup.html")) return;
  if (message.type === "APPLY_GROUPS" || message.type === "UNDO_GROUPS") {
    cancelAuto(message.windowId);
    ready.then(async () => {
      if (message.type === "UNDO_GROUPS" && (preferences.automatic || preferences.autoMerge)) {
        await chrome.storage.session.set({ [autoKey(message.windowId)]: { paused: true } });
      }
      return changeGroups(message);
    }).then(respond, () => respond({ text: "Your browser could not finish. Check your groups and retry." }));
    return true;
  }
  if (message.type === "RESTORE_SLEEPING") {
    restoreSleeping(message.windowId).then(respond, () => respond({ failed: true }));
    return true;
  }
  if (message.type === "READ_PAGE") {
    if (message.force && !preferences.strictPrivacy) {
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
