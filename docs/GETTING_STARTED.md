# Your first five minutes with TabMind

1. [Download TabMind](https://tabmind-by-yash.vercel.app/TabMind.zip) and
   extract it into a permanent folder. In desktop Chrome, visit
   `chrome://extensions`, enable **Developer mode**, click **Load unpacked**
   and select the folder containing `manifest.json`. Pin TabMind from the
   Extensions menu for quick access.
2. Open the React [state](https://react.dev/reference/react/useState) and
   [effect](https://react.dev/reference/react/useEffect) pages, plus the Python
   [tutorial](https://docs.python.org/3/tutorial/) and
   [library reference](https://docs.python.org/3/library/) in a fresh window.
3. Wait about four seconds for groups to form automatically. No website
   permission or settings change is required. Existing same-name groups
   in each window also merge by default, including numbered copies.
4. Open another related page to see it join an existing group. Click a group
   name in Chrome to collapse or expand it. The eligible count can reach
   zero because grouped tabs are protected.
5. Try **Undo last grouping** before rearranging tabs. Chrome may keep
   subsequent edits instead of restoring the original order. Up to five Undo actions
   are kept per window. Reloading the extension clears them.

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

Try opening two React guides in an empty window. Allow about four seconds
after the pages load. A React group should appear. Open a third React guide
and it can join the group on its own. No preview or additional switch is
needed. Automatic creation always requires at least two related tabs.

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
If you used auto-merge in v1.3.0, it now matches all sites.
**Undo last grouping** pauses
automation for that window. Click **Resume** to start again.

## When a tab changes topic

With either automation switch on, TabMind waits briefly after a title or URL
change. If the title clearly belongs to a different topic, the tab leaves
its group and stays open. This works on sites like YouTube that change the
video without reloading the whole page. The check uses the tab title and
group name, so it needs no extra site access. Later matching can add the
tab to a suitable group.

Unclear titles, shared groups, configured project names, and groups
containing excluded pages are left alone. **Undo last grouping** restores
membership when possible and pauses automation for that window.

## Optional Python mode

TabMind runs previews and automatic grouping in Chrome by default.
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
must provide it in the X-TabMind-Key header. Install the Python 3.12 runtime
with `python -m pip install --require-hashes -r backend/requirements.lock`.
Turn the switch off and save to return to JavaScript before stopping Python.

## Troubleshooting

- **No tabs available** — Use ordinary HTTP or HTTPS pages in the same
  regular window. Pinned, grouped, excluded and Incognito tabs are skipped.
- **Title only** — This works without additional access. Expand a tab for
  **Allow site access**, or enable all-site scanning. Revoke either grant
  in Settings → **Remove web access**.
- **Cannot reach the local API** — Reload the updated extension at
  `chrome://extensions`. If you previously enabled Python, turn it off in
  **Grouping preferences**, save and preview again.
- **Frozen or sleeping** — TabMind uses cached details or shows **Title ready**.
  Repeated generic titles like Dashboard can fall back to their website when
  no topic is found. No manual refresh is needed to group these tabs.
  Save edits before repair. Granting access alone does not wake sleeping
  tabs. Chrome can wait for activation before resuming a frozen page.
- **Updating** — Click **Check for updates** in the popup or wait for the
  automatic check at startup and every six hours. A **NEW** badge means a
  newer version is available. Select **Update now** to download the verified
  ZIP. Keep the popup open until the download starts. If verification fails,
  check your connection and retry. Finish Undo first. Extract over the existing
  extension folder and click the reload arrow at `chrome://extensions`.
  To uninstall, choose **Remove** on that page. Existing Chrome groups
  may remain. Use Chrome's Ungroup control if needed.
