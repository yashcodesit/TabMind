# Chrome extension

## Test in Chrome

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked**. Select this folder, which contains [manifest.json](manifest.json).
3. Check that Chrome shows **TabMind 0.1.0** with no errors.
4. Open **Extensions** (the puzzle piece), pin TabMind and click its toolbar icon.
5. Expect **Background worker connected**. Click **Run check** and confirm
   the same green result. Close and reopen the popup to repeat the startup check.
6. After editing code, click the reload arrow on TabMind's card and reopen the popup.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Manifest missing | Select the extracted `extension` folder, one level below the repository root. |
| Connection failed | Reload the extension, reopen it and click **Run check**. Check the card's **Errors** button if present. |
| Worker marked inactive | Chrome can stop idle workers. Open the popup to wake it, then check the connection result. |
| Unexpected popup behavior | Right-click inside the popup, choose **Inspect** and check the Console. For worker logs, click **service worker** on the extension card. |

To uninstall, click **Remove** on the extension card. Your source files stay on disk.

## Follow a check through the code

1. [manifest.json](manifest.json) tells Chrome which popup, icons and worker to load.
2. [popup.html](popup/popup.html) defines the status and button. [popup.css](popup/popup.css)
   styles the checking, success, failure and keyboard focus states.
3. [popup.js](popup/popup.js) reads the manifest version and sends `CHECK_WORKER`
   on opening and on each click. It disables the button until the check finishes.
4. [background.js](background.js) replies to that message from this extension.
   The popup shows success only when it receives `ready: true`.

This checks Chrome messaging only. No Python service is involved.
See Chrome's [unpacked extension tutorial](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
and [worker lifecycle guide](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).
