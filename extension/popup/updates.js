import { newer, verifiedZip } from "../services/updates.js";

const installed = chrome.runtime.getManifest().version;
const panel = document.getElementById("update");
const hint = document.getElementById("updateHint");
const download = document.getElementById("updateNow");
const check = document.getElementById("checkRelease");

function render(value) {
  panel.hidden = !newer(value?.version, installed);
  if (!panel.hidden) document.getElementById("nextVersion").textContent = "v" + value.version;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.release) render(changes.release.newValue);
});
render((await chrome.storage.local.get("release")).release);

async function refresh() {
  check.disabled = true;
  check.textContent = "Checking…";
  const result = await chrome.runtime.sendMessage({ type: "CHECK_RELEASE" }).catch(() => null);
  if (result) render(result);
  check.textContent = !result ? "Check failed · Retry" : panel.hidden ? "Up to date ↻" : "Update available ↻";
  check.disabled = false;
  return result;
}
check.onclick = refresh;

download.onclick = async () => {
  download.disabled = true;
  hint.textContent = "Checking the latest ZIP…";
  try {
    const latest = await refresh();
    if (!latest) throw new Error("Offline");
    if (panel.hidden) return;
    const blob = await verifiedZip(latest);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "TabMind.zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    hint.textContent = "Extract the ZIP over your existing folder, then reload TabMind on the Extensions page.";
  } catch {
    hint.textContent = "Couldn’t verify the download. Try again.";
  } finally {
    download.disabled = false;
  }
};
