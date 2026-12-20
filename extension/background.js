// Register synchronously so Chrome can wake the worker for each popup check.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id === chrome.runtime.id && message?.type === "CHECK_WORKER") {
    respond({ ready: true });
  }
});
