export const allSites = { origins: ["http://*/*", "https://*/*"] };

export function eligibleTab(tab) {
  if (tab.pinned || tab.id < 0 || !Number.isInteger(tab.id)) return null;
  let url;
  try { url = new URL(tab.url); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) ||
      url.hostname === "chromewebstore.google.com" ||
      (url.hostname === "chrome.google.com" && url.pathname.startsWith("/webstore"))) return null;

  const site = url.protocol + "//" + url.hostname + "/*";
  // Paths can also contain usernames and account IDs.
  return {
    id: tab.id, site, host: url.hostname, address: url.origin,
    title: tab.title?.replace(/\S*@\S*/g, "[redacted]").trim().slice(0, 200) || url.hostname,
    available: !tab.discarded && tab.status === "complete"
  };
}

export async function listTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const eligible = tabs.map(eligibleTab).filter(Boolean);
  return { eligible, skipped: tabs.length - eligible.length };
}

export async function readPage(tab) {
  if (!tab.available) return { state: "Unavailable" };
  let timer;
  try {
    if (!await chrome.permissions.contains({ origins: [tab.site] })) {
      return { state: "Title only" };
    }
    const injection = chrome.scripting.executeScript({
      target: { tabId: tab.id }, files: ["content/content.js"]
    });
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => resolve([]), 3000);
    });
    const [frame] = await Promise.race([injection, timeout]);
    const result = frame?.result;
    if (result?.paused) return { state: "Paused" };
    if (result?.origin === tab.address) {
      return {
        state: result.description || result.headings.length ? "Extracted" : "No metadata",
        description: result.description, headings: result.headings
      };
    }
  } catch {
    // A tab may close, navigate, or lose site access between query and injection.
  } finally {
    clearTimeout(timer);
  }
  return { state: "Unavailable" };
}
