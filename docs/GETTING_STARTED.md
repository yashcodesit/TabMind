# Your first five minutes with TabMind

## Install on Windows

1. [Download TabMind.zip](https://tabmind-by-yash.vercel.app/TabMind.zip). Right-click it, choose **Extract All** and keep the extracted folder.
2. Paste your browser’s address into the address bar and press **Enter**.

   | Browser | Extensions page |
   | --- | --- |
   | Google Chrome | `chrome://extensions` |
   | Microsoft Edge | `edge://extensions` |
   | Brave | `brave://extensions` |

3. Turn on **Developer mode**. Click **Load unpacked** and choose the folder containing `manifest.json`. Pin TabMind from the Extensions menu for quick access.

The same ZIP was tested in all three browsers on Windows. Other browsers are unverified. Firefox [doesn't support the background worker this build uses](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background#browser_support).

## See it work

TabMind starts grouping and merging duplicate groups in open windows as soon as you install it.

1. In one window, open the React [state](https://react.dev/reference/react/useState) and [effect](https://react.dev/reference/react/useEffect) guides in separate tabs.
2. Wait about four seconds. Click the group name to collapse or expand it. Add a third React guide to see it join.
3. Open TabMind and choose **Undo last grouping** to reverse the latest action and pause automation in this window. Click **Resume** to restart.

TabMind remembers up to five actions per window. Rearranging tabs can change the restored order. Reloading the extension clears Undo history.

![Example project preview](store/preview.png)

## Make it yours

Use the sliders icon → **Grouping preferences**. Add one project per line,
such as OrbitLab and North-Bay. Include the names in at least two titles
each. Exclude sites like work email before enabling website scans. Save
your changes. Automatic grouping is optional and shares the same five-action history.

![Project and exclusion settings](store/preferences-light.png)

## Create groups from two related tabs

New installations have **Automatically group tabs** and **Auto-merge & match
tabs** on, with **Ungrouped tabs needed to start** and **Minimum tabs per
group** set to **2**. Updates preserve saved settings. To use the new
defaults without changing other preferences, adjust these four controls
in **Grouping preferences** and save.

## Match tabs and merge duplicate groups automatically

**Auto-merge & match tabs** is on by default.
It applies to all regular windows separately. Matching names, including
numbered copies, combine under the first unnumbered group when available.
Leave this off if you intentionally use the same name for different groups.
Shared groups and groups containing excluded pages are skipped.

TabMind compares eligible ungrouped tabs with named groups in the same window,
including groups you created yourself. It uses group names, tab titles, website
names and, when available, permitted cached headings and descriptions. A FlowPilot
deployment on Vercel can join the group holding your FlowPilot repository.
Uncertain matches stay ungrouped. Either switch enables matching. Only
**Automatically group tabs** creates groups, and only **Auto-merge & match
tabs** combines duplicates.

Matching works with a single new tab and requires no extra permissions.

**Undo last grouping** pauses
automation for that window. Click **Resume** to start again.

## When a tab changes topic

TabMind waits for the page title to settle. A Python lesson can join
**Python**. Switching that tab to an HTML course takes it out of **Python**
but can keep it in a broader **Development** group. The same rule applies
to other topics, such as flights and hotels within **Travel**.

When there’s a clear destination, the tab moves directly. Otherwise a
clear topic change leaves it open outside the old group. **Undo last grouping**
restores membership when possible and pauses automation for that window.

Titles work without extra permissions. On media sites, a short artist and
track title can suggest music. With site access and background scans on,
TabMind can also check an unclear title against a published page category
or music channel marker. The category can be cached for ungrouped tabs.
No channel names are stored by that check. These clues can be ambiguous.

Shared groups, groups named after configured projects and groups containing
excluded pages are protected from automatic removal.

## Privacy and updates

In **Grouping preferences**, turn off background scans or caching, protect sites from reloads or clear stored data. Strict privacy uses titles locally and gives new groups generic names. Pause animations in the popup or preferences.

Update checks run at installation, when the browser starts and every six hours. Vercel receives normal network information such as your IP address. Checks send no tab titles, page details, cookies or installed version. TabMind checks the ZIP against the published SHA-256 checksum before download.

## Optional Python mode

TabMind runs previews and automatic grouping in your browser by default.
The public ZIP only includes the on-device JavaScript engine.

If you loaded the repository's `extension` folder, **Settings → Grouping
preferences** also offers **Use local Python instead of JavaScript**.
Leave it off for normal use. To compare results with the Python backend,
start `python -m backend.app` from the project root in your configured Python
environment, enable the switch and save. This sends tab IDs, titles,
available headings and descriptions, project names and grouping limits
to the local service at `127.0.0.1:8000`. Only use a server you trust.
Paste the private pairing code printed on startup into Grouping preferences before saving.
Repeat when the server or browser restarts. Keep the code out of logs and screenshots.
For the offline API docs, use Authorize with the same code. Other local clients
must provide it in the X-TabMind-Key header. Install dependencies in a Python 3.12 environment
with `python -m pip install --require-hashes -r backend/requirements.lock`.
Turn the switch off and save to return to JavaScript before stopping Python.

## Troubleshooting

- **No tabs available** — Use ordinary HTTP or HTTPS pages in the same
  regular window. Pinned, grouped, excluded and private tabs are skipped.
- **Title only** — This works without additional access. Expand a tab for
  **Allow site access**, or enable all-site scanning. Revoke either grant
  in Settings → **Remove web access**.
- **Cannot reach the local API** — Reload the updated extension on the
  [Extensions page](#install-on-windows). If you previously enabled Python, turn it off in
  **Grouping preferences**, save and preview again.
- **Frozen or sleeping** — TabMind uses cached details or shows **Title ready**.
  Repeated generic titles like Dashboard can fall back to their website when
  no topic is found. No manual refresh is needed to group these tabs.
  Save edits before repair. Granting access alone does not wake sleeping
  tabs. Your browser can wait for activation before resuming a frozen page.
- **Updating** — Click **Check for updates** in the popup or wait for the
  automatic check at startup and every six hours. A **NEW** badge means a
  newer version is available. Select **Update now** to download the verified
  ZIP. Keep the popup open until the download starts. If verification fails,
  check your connection and retry. Finish Undo first. Extract over the existing
  extension folder and click the reload arrow on the [Extensions page](#install-on-windows).
  To uninstall, choose **Remove** on that page. Existing tab groups
  may remain. Use your browser’s Ungroup control if needed.
