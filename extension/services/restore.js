import { allSites, eligibleTab } from "./tabService.js";

const scans = new Map();

// One batch per window. Only an explicit user scan starts a batch.
export function restoreSleeping(windowId) {
  if (!scans.has(windowId)) {
    scans.set(windowId, restore(windowId).finally(() => scans.delete(windowId)));
  }
  return scans.get(windowId);
}

async function restore(windowId) {
  const queue = (await chrome.tabs.query({ windowId }))
    .filter(tab => tab.discarded && eligibleTab(tab));
  let restored = 0;
  async function next() {
    while (queue.length) {
      const { id } = queue.shift();
      try {
        if (!await chrome.permissions.contains(allSites)) return;
        const tab = await chrome.tabs.get(id);
        if (tab.windowId !== windowId || !tab.discarded || tab.active || !eligibleTab(tab)) continue;
        // Chrome has already unloaded this document. Never reload a live page here.
        await chrome.tabs.reload(id);
        restored++;
        // Stagger restores. The normal onUpdated listener extracts on completion.
        for (let i = 0; i < 40; i++) {
          await new Promise(resolve => setTimeout(resolve, 250));
          const current = await chrome.tabs.get(id);
          if (!current.discarded && current.status === "complete") break;
        }
      } catch { /* Closed or no longer accessible. Keep the other tabs moving. */ }
    }
  }
  await Promise.all([next(), next(), next()]);
  return { restored };
}
