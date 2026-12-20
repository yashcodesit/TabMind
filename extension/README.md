# Chrome extension

## Test in Chrome

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked**. Select this folder, which contains [manifest.json](manifest.json).
3. Upgrading from Phase 1? Click the reload arrow on the existing card instead of loading a second copy. Verify **TabMind 0.2.0**.
4. Open **Extensions** (the puzzle piece), pin TabMind and click its toolbar icon.
5. Check for the **Sample data** badge and try the following steps.

| Action | Expected result |
| --- | --- |
| Open the popup | 40 open tabs and 5 suggested groups, regardless of your real tab count |
| Click a group or focus it and press Enter | Its sample titles appear. Toggle again to close. |
| Click **Expand all** | Scroll inside the list to browse all titles. **Collapse all** closes the rows. |
| Click **Organize tabs** | Brief loading state, then **5 sample groups created** and **Undo**. Actual Chrome tabs stay unchanged. |
| Click **Undo** | Preview returns and all rows close. |
| Open the sliders and choose **Dark** | The theme stays dark when you close and reopen the popup. |
| Turn off **Sample tabs** | Zero tabs, empty list and disabled action. Turn it back on to restore the preview. |
| Click **Worker connected ↻** | The extension worker responds again. The ML indicator remains **Demo only**. |

Reopening starts a fresh demo. Only the theme is stored locally.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Manifest missing | Select the extracted `extension` folder, one level below the repository root. |
| Connection failed | Reload the extension, reopen it and click **Run check**. Check the card's **Errors** button if present. |
| Worker marked inactive | Chrome can stop idle workers. Open the popup to wake it, then check the connection result. |
| Unexpected popup behavior | Right-click inside the popup, choose **Inspect** and check the Console. For worker logs, click **service worker** on the extension card. |

To uninstall, click **Remove** on the extension card. Your source files stay on disk.

## Follow the dashboard through the code

1. [manifest.json](manifest.json) tells Chrome which popup, icons and worker to load.
2. [popup.html](popup/popup.html) defines the interface. [popup.css](popup/popup.css)
   styles both themes and uses [stack.svg](popup/stack.svg) for the illustration.
3. [sample.js](popup/sample.js) supplies synthetic titles and group icons.
   [popup.js](popup/popup.js) computes totals, renders expandable rows and simulates
   organization with a 700 ms delay. To change a count, edit the group's title list.
4. [worker-check.js](popup/worker-check.js) reads the version and sends `CHECK_WORKER`
   on startup and footer clicks. [background.js](background.js) replies.
   The popup shows success only when it receives `ready: true`.

This checks Chrome messaging only. No Python service is involved.
See Chrome's [unpacked extension tutorial](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
and [worker lifecycle guide](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).
