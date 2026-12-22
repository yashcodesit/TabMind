import { allSites, eligibleTab } from "./tabService.js";
import { cachedMetadata } from "./metadataCache.js";
import { ready, canReload } from "./preferences.js";

const scans = new Map();

// Only a deliberate scan may retry an unreadable document by reloading it.
// Subsequent navigation events run ordinary reads, never another reload.
export async function recoverFailedRead(snapshot, result) {
  await ready;
  if (!["Unavailable", "No response", "Timed out"].includes(result.state)) return result;
  try {
    if (!snapshot || !await chrome.permissions.contains(allSites)) return result;
    const tab = await chrome.tabs.get(snapshot.id);
    if (!canReload(tab) || tab.frozen || tab.active || tab.audible || tab.highlighted || tab.pendingUrl ||
        tab.windowId !== snapshot.windowId || tab.url !== snapshot.url ||
        !eligibleTab(tab)?.available) return result;
    await chrome.tabs.reload(tab.id);
    return { state: "Reloading" };
  } catch {
    return result;
  }
}

// One batch per window. Only an explicit user scan starts a batch.
export function restoreSleeping(windowId) {
  if (!scans.has(windowId)) {
    scans.set(windowId, restore(windowId).finally(() => scans.delete(windowId)));
  }
  return scans.get(windowId);
}

async function restore(windowId) {
  await ready;
  const queue = (await chrome.tabs.query({ windowId }))
    .filter(tab => tab.discarded && eligibleTab(tab));
  let restored = 0;
  async function next() {
    while (queue.length) {
      const { id } = queue.shift();
      try {
        if (!await chrome.permissions.contains(allSites)) return;
        const tab = await chrome.tabs.get(id);
        if (tab.windowId !== windowId || !tab.discarded || tab.active || tab.pendingUrl || !eligibleTab(tab)) continue;
        if (await cachedMetadata(tab, eligibleTab(tab).site)) continue;
        // Reading the snapshot is asynchronous. Recheck access and identity
        // in case the tab woke up or the user revoked permission meanwhile.
        if (!await chrome.permissions.contains(allSites)) return;
        const latest = await chrome.tabs.get(id);
        if (!canReload(latest) || latest.windowId !== windowId || latest.url !== tab.url || latest.pendingUrl ||
            latest.active || !latest.discarded || !eligibleTab(latest)) continue;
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
