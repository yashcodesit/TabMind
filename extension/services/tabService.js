import { excludedHost, ready, preferences } from "./preferences.js";

export const allSites = { origins: ["http://*/*", "https://*/*"] };
export const isLeetCode = host => /(^|\.)leetcode\.(com|cn)\.?$/i.test(host || "");

export function eligibleTab(tab) {
  if (tab.incognito || tab.pinned || tab.groupId >= 0 || tab.id < 0 || !Number.isInteger(tab.id)) return null;
  let url;
  try { url = new URL(tab.url); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) || excludedHost(url.hostname) ||
      url.hostname === "chromewebstore.google.com" ||
      (url.hostname === "chrome.google.com" && url.pathname.startsWith("/webstore"))) return null;

  const site = url.protocol + "//" + url.hostname + "/*";
  // Paths can also contain usernames and account IDs.
  return {
    id: tab.id, site, host: url.hostname, address: url.origin,
    title: tab.title?.replace(/[^\s@]+@\S*|(?:https?:\/\/|www\.)\S+|\b(?:\d[ -]?){12,19}\b|\b(?:password|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "[redacted]").trim().slice(0, 200) || url.hostname,
    available: !tab.discarded && tab.status === "complete"
  };
}

export async function listTabs() {
  await ready;
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const eligible = tabs.map(eligibleTab).filter(Boolean);
  return { eligible, skipped: tabs.length - eligible.length };
}

export async function readPage(tab) {
  await ready;
  if (preferences.strictPrivacy) return { state: "Title only" };
  if (excludedHost(tab.host)) return { state: "Excluded" };
  if (!tab.available) return { state: "Loading" };
  let timer;
  try {
    if (!await chrome.permissions.contains({ origins: [tab.site] })) {
      return { state: "Title only" };
    }
    const injection = chrome.scripting.executeScript({
      target: { tabId: tab.id }, files: ["content/content.js"], injectImmediately: true
    });
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => resolve(null), 3000);
    });
    const frames = await Promise.race([injection, timeout]);
    if (!frames) return { state: "Timed out" };
    const [frame] = frames;
    const result = frame?.result;
    if (result?.paused) return { state: "Paused" };
    if (result?.origin === tab.address) {
      return {
        state: result.signal || result.description || result.headings.length ? "Extracted" : "No metadata",
        description: result.description, headings: result.headings, ...(result.signal && { signal: result.signal })
      };
    }
    if (result?.origin) return { state: "Navigating" };
    return { state: "No response" };
  } catch (error) {
    // Never show raw errors: Chrome can include private URLs.
    if (/permission|cannot access|not allowed|restricted/i.test(error.message)) {
      return { state: "Restricted" };
    }
    if (/frame|navigat/i.test(error.message)) return { state: "Navigating" };
  } finally {
    clearTimeout(timer);
  }
  return { state: "Unavailable" };
}
