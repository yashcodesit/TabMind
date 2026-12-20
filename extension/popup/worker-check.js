const button = document.querySelector("#check");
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
    statusLine.textContent = "Worker connected";
  } catch {
    statusLine.dataset.state = "error";
    statusLine.textContent = "Worker offline · Retry";
  } finally {
    button.disabled = false;
  }
}

button.addEventListener("click", checkWorker);
checkWorker();
