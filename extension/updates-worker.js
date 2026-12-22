import { latestRelease, newer } from "./services/updates.js";

const alarm = "tabmind-release";
const interval = 360;
let pending;

async function showBadge(release) {
  const available = newer(release?.version, chrome.runtime.getManifest().version);
  await chrome.action.setBadgeBackgroundColor({ color: "#12664e" });
  await chrome.action.setBadgeText({ text: available ? "NEW" : "" });
  await chrome.action.setTitle({ title: available ? "TabMind · Update available v" + release.version : "Open TabMind" });
}

async function refresh() {
  const release = await latestRelease();
  await chrome.storage.local.set({ release });
  await showBadge(release);
  return release;
}

function check() {
  // Preserve the last verified notice while offline.
  pending ??= refresh().catch(() => null).finally(() => { pending = null; });
  return pending;
}

async function start() {
  await chrome.alarms.create(alarm, { periodInMinutes: interval });
  await showBadge((await chrome.storage.local.get("release")).release);
  await check();
}

if (chrome.alarms) {
  chrome.runtime.onInstalled.addListener(start);
  chrome.runtime.onStartup.addListener(start);
  chrome.alarms.onAlarm.addListener(event => {
    if (event.name === alarm) check();
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== "CHECK_RELEASE" || sender.id !== chrome.runtime.id ||
        sender.url !== chrome.runtime.getURL("popup/popup.html")) return;
    check().then(respond);
    return true;
  });
}
