import "./background.js";
import { eligibleTab, readPage, allSites } from "./services/tabService.js";
import { restoreSleeping, recoverFailedRead } from "./services/restore.js";

// Work continues when the toolbar popup closes. No browsing data goes to disk.
const pending = new Map();
const running = new Set();
const recent = new Map();

function enqueue(id) {
  recent.delete(id);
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
      for (const resolve of waiters) resolve(result);
      running.delete(id);
      pump();
    });
  }
}

async function scan(id) {
  const raw = await chrome.tabs.get(id);
  const tab = eligibleTab(raw);
  if (!tab) return { state: "Unavailable" };
  if (raw.discarded) return { state: "Sleeping" };
  if (raw.frozen) return { state: "Frozen" };
  let result = await readPage(tab);
  if (tab.available && ["Unavailable", "No response", "Navigating", "Timed out"].includes(result.state)) {
    // A newly committed document or renderer can be briefly unreachable.
    await new Promise(resolve => setTimeout(resolve, 450));
    const updated = await chrome.tabs.get(id);
    if (updated.discarded) return { state: "Sleeping" };
    if (updated.frozen) return { state: "Frozen" };
    const latest = eligibleTab(updated);
    if (latest?.available && latest.address === tab.address) result = await readPage(latest);
  }
  if (!pending.has(id) && tab.available && result.state === "Extracted") {
    const entry = { origin: tab.address, result, time: Date.now() };
    recent.set(id, entry);
    setTimeout(() => {
      if (recent.get(id) === entry) recent.delete(id);
    }, 15000);
  }
  return result;
}

async function automatic(id) {
  if (await chrome.permissions.contains(allSites)) await enqueue(id);
}
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.status || change.url || change.pinned !== undefined || change.discarded || "frozen" in change) recent.delete(id);
  if (tab.status === "complete" && (change.status || change.url || change.pinned === false || change.frozen === false)) automatic(id);
});
chrome.tabs.onActivated.addListener(({ tabId }) => automatic(tabId));
chrome.tabs.onRemoved.addListener(id => recent.delete(id));
chrome.permissions.onRemoved.addListener(() => recent.clear());

async function scanOpenTabs() {
  if (!await chrome.permissions.contains(allSites)) return;
  for (const tab of await chrome.tabs.query({})) {
    if (eligibleTab(tab)?.available) enqueue(tab.id);
  }
}
chrome.permissions.onAdded.addListener(scanOpenTabs);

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
        if (latest.windowId !== windowId || !eligibleTab(latest)?.available) continue;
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
  if (message.type === "RESTORE_SLEEPING") {
    restoreSleeping(message.windowId).then(respond, () => respond({ failed: true }));
    return true;
  }
  if (message.type === "READ_PAGE") {
    const cached = recent.get(message.id);
    if (!message.force && cached?.origin === message.origin && Date.now() - cached.time < 15000) {
      respond(cached.result);
      return;
    }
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
