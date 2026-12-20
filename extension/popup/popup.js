const button = document.querySelector("button");
const statusLine = document.querySelector("#status");
document.querySelector("#version").textContent = "v" + chrome.runtime.getManifest().version;

async function checkWorker() {
  button.disabled = true;
  statusLine.dataset.state = "pending";
  statusLine.textContent = "Checking connection…";
  try {
    const reply = await chrome.runtime.sendMessage({ type: "CHECK_WORKER" });
    if (reply?.ready !== true) throw new Error("Unexpected worker response");
    statusLine.dataset.state = "ready";
    statusLine.textContent = "Background worker connected";
  } catch {
    statusLine.dataset.state = "error";
    statusLine.textContent = "Connection failed. Reload TabMind in chrome://extensions and retry.";
  } finally {
    button.disabled = false;
  }
}

button.addEventListener("click", checkWorker);
checkWorker();
