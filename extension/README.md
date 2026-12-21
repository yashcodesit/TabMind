# Test live tabs in Chrome

## Install or update

1. Go to `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select this folder containing [manifest.json](manifest.json).
   If you already loaded TabMind, use the reload arrow on its card instead.
3. Check for **TabMind 0.11.0**. Review the `tabGroups` permission and re-enable
   the extension if Chrome disabled it during the update.
4. Pin TabMind from Chrome's Extensions menu and open its popup.

## Grouping preferences

Open the sliders in TabMind and choose **Grouping preferences**. You can also
open **Extension options** from the TabMind details page. Choose **Save preferences**
to apply edits across this Chrome profile. **Restore defaults** fills the form.
Save again to confirm the reset. The popup theme remains a separate setting.

| Setting | Default | Effect |
| --- | --- | --- |
| Automatically group tabs | Off | Create native groups in the background after eligible loads in regular windows. |
| Start with at least | 6 | Require 2–500 eligible inputs in that window. More than 500 skips the run. |
| Maximum groups | 10 | Search up to this many clusters per batch, from 2 through 10. |
| Minimum tabs per group | 1 | Leave smaller clusters ungrouped. Choose 1–500. Automation always requires at least two members and skips the Other Tabs fallback. |
| Group colors | All nine | Pick at least one. Colors cycle in display order. |
| Excluded websites | Empty | Enter one hostname or URL per line. Paths and ports are discarded. The host and all subdomains are skipped. |
| Project names | Empty | Up to 50 names, one per line. Use one or two words, up to 32 characters. Two projects with two unambiguous title matches each can guide membership. |

Excluding `example.org` also skips `mail.example.org` but leaves `notexample.org`
eligible. The filter runs before scanning, previewing, repairing or grouping.
Editing exclusions clears cached page metadata and leaves Undo intact.
Exclusions do not revoke Chrome site permissions or undo earlier groups.

### Test automation safely

1. Start the [local API](../README.md#3-install-the-backend). Use a disposable
   Chrome profile for testing because automation is a profile-wide setting.
2. Open two copies of a React tutorial and two copies of a shopping page
   in a normal window. Add an unrelated page, then exclude its hostname.
3. Set the start threshold to 4, maximum groups to 2 and minimum size to 2.
   Choose two colors. Save, reopen settings and check the saved values.
   Preview manually first. The excluded page should be absent.
4. Enable automatic grouping, save and close the popup. Open or reload an
   eligible test page. About four seconds after the last eligible load,
   TabMind scans that window and calls the local API. Allow extra time for
   extraction and clustering. The pairs should receive your chosen colors.
5. Choose **Undo last grouping**. It pauses automation in that window for
   this session. Reload a test page to verify that it stays ungrouped.
   Choose **Resume** to allow the next eligible load to trigger grouping.
6. With the API stopped, a qualifying load should leave tabs in place and
   show an error in the popup. Restart Python and load another eligible page.
   Turn off automatic grouping and save when finished.

Saving settings alone does not rearrange tabs. Automatic grouping is separate
from site access and auto-scan. It can use titles alone. Each run creates
new groups from eligible ungrouped tabs, never adds to existing groups, and
replaces the window's previous Undo if it creates a group. Pinning and manual
groups remain protected. Automatic grouping skips incognito tabs.

### Implementation

- [Preferences](services/preferences.js) validates saved values and updates
  each context when Chrome storage changes. [Options](options/index.html)
  uses [form logic](options/options.js) and [styles](options/options.css).
- [Automation](services/automation.js) waits for page loads to settle, checks
  window state and exclusions, and rechecks page identity around the API call.
  [The worker](automatic.js) cancels stale work and pauses after Undo.
- [Preference tests](../tests/preferences.test.mjs) run with
  `node --test tests/*.test.mjs` from the repository root.

## Preview real tabs

1. After [installing the backend](../README.md#3-install-the-backend), run
   ` .\.venv\Scripts\python.exe -m backend.app ` in the project root. Keep it open.
2. Open a fresh Chrome window with [Thinking in React](https://react.dev/learn/thinking-in-react)
   and a shopping page. Right-click each tab and choose **Duplicate** once
   to make two pairs. Leave them unpinned. Exact labels depend on the titles and metadata.
3. Open TabMind and wait for the scan to finish. **Preview groups** works
   with titles alone. For richer input, allow a site and wait for **Extracted**.
   A **Cached** row contributes its last available description and headings.
4. Click **Preview groups** and keep the popup open. Expand a group to see
   the submitted tab titles. Use **Expand all** to see every group and **Tab details**
   to return to the scan. Group membership is a suggestion. No tabs move or close.
5. Close a tab and reopen TabMind. Request a new preview. The closed tab
   should be absent. Tab and permission changes invalidate an open preview.
6. Stop Python with **Ctrl+C** and retry. Expect a local API error with the
   scan still visible. Restart Python and retry without reloading any sites.
   **Worker connected** checks Chrome messaging only. If the server is running,
   check [the extension origin](../docs/API.md#extension-origin).

Preview excludes paused, loading and navigating rows. Other eligible tabs
can use their display title alone. A title may be a hostname. No eligible
input keeps the button disabled. For more than 500 inputs, use a smaller
window. **Ungrouped** lists submitted tabs without usable keywords. One
suggestion means the backend found no better split. Results live only in
the open popup. Preview never triggers scan repair or a page reload.

## Organize and undo

1. Use the two pairs above in a disposable window. Interleave the pairs to
   make changes to tab order visible. Pin an extra page and place another
   in a manually named group. Note their order, membership and color.
2. **Preview groups** should exclude the pin and manual group. Expand each
   suggestion first. **Tab details** dismisses the preview without changes.
3. Click **Organize tabs**. Chrome groups the suggested tabs and assigns
   the preview colors in order. Click a native group label to collapse or
   expand it. Any **Ungrouped** entries remain separate. Grouped tabs disappear
   from the scan, so zero eligible web tabs can mean everything is organized.
4. Reopen the popup and click **Undo last grouping**. With no intervening
   tab changes, check that the original order returns and the pin and manual
   group still match. Python can be stopped before undoing.
5. Repeat, move one member into the manual group and undo. That member stays
   there. If you add a new member to a TabMind group, Undo leaves that entire
   group in place. It never reopens a closed tab or pulls one from another window.

![After applying three groups, no eligible pages remain](../docs/screenshots/undo.png)

Undo is one level per window. Another grouping replaces it. Closing the popup
or revoking site access preserves it. Closing the window, reloading the
extension or restarting Chrome clears it. Changes to order, pinning, membership
or the set of open tabs disable automatic reordering. Renaming or recoloring a
TabMind group alone does not protect it from Undo. Avoid dragging tabs during
an operation. If Chrome interrupts grouping, check the popup for Undo.

## Try a controlled example

Use a fresh normal window so the counts are predictable. No Python service is needed.

| Step | Expected result |
| --- | --- |
| Open [Example Domain](https://example.com/) and [Example.org](https://example.org/) plus `chrome://extensions`. Close other tabs in this window. | **2 web tabs** and **1 skipped** |
| Pin Example.org and reopen TabMind. | **1 web tab** and **2 skipped** |
| Expand Example Domain. | The address appears. On a fresh install the badge says **Title only**. |
| Click **Allow site access** and decline. | The tab remains available by title. You can retry. |
| Retry and approve example.com. Reopen the popup if Chrome closed it. | Look for **Extracted** and the heading “Example Domain”. |
| Unpin Example.org, then reopen. | Two tabs appear again. Access to example.com does not authorize example.org. |
| Click **Expand all**, **Collapse all**, then **Enable auto-scan on all sites** and approve. | The list shows the latest eligible tabs and page details. |
| Close both web pages and reopen the popup. | Zero eligible tabs and instructions to open a web page. |

A normal toolbar popup closes when you switch away. To watch automatic updates,
right-click inside the popup, select **Inspect**, and leave DevTools open while
you open, close, pin or rename tabs. Refresh manually after a page changes
its content without changing its title or URL.

## Check frozen tab recovery

1. Allow access to a test site and confirm **Extracted**. Expand the row and note its headings.
2. Leave that tab in the background. If Chrome freezes it, reopen TabMind
   without switching back. In a disposable developer profile, you can also
   use **Freeze** in `chrome://discards` if that control is available.
3. Confirm **Cached** and expand the row. The headings should match, with a
   **Last read** timestamp. Closing and reopening the popup preserves them.
4. Activate the tab again. After the new scan, expect **Extracted**.
5. Navigate to a different page on the same site. The previous headings should
   disappear. Close the test tab to remove its snapshot.

Reloading the extension clears the session cache. A page already frozen at
installation has no snapshot until Chrome resumes it. No manual page refresh is needed.

## Test automatic scanning

After approval, switch to a webpage and reopen the popup. **Scan & repair tabs**
rescans loaded pages and restores eligible uncached discarded tabs without switching focus. Detected login or contact
fields show **Paused**. After signing in normally, check again. A navigation
or disappearance of a detected login field triggers another read. Restoring many tabs can increase memory use.

On disposable test pages, open Settings and confirm **Reload pages**. This
reloads eligible loaded tabs in the current window, skipping detected login
gates. Save work first. Use **Remove web access** to revoke grants afterward.

[automatic.js](automatic.js) queues scans in the service worker, limits concurrent
reads to four and temporarily reuses results. It imports the original worker
check. The first all-sites grant scans across windows. The dashboard stays scoped
to the current window.

## What the badges mean

- **Title only** means you can grant access for this site. You can also leave it off.
- **Extracted** means a description or heading was found.
- **Cached** means the current tab and URL match an earlier successful scan. Content may have changed since the displayed time.
- **Frozen** means no matching snapshot is available. The title and site are still usable.
- **No metadata** means the page didn't provide usable text in the supported elements.
- **Sleeping** means Chrome discarded the page. Click **Scan & repair tabs** once for the window.
- **Loading** updates after the page loads. A scan shows its progress while reading tabs.

To review or revoke site access, open **Details** on TabMind's extension card
and change **Site access**. Reopen TabMind after changing access.
Chrome's **Remove** button uninstalls the extension and leaves the source files intact.

## How the code works

1. [tabService.js](services/tabService.js) queries the current window and filters
   pinned tabs, grouped tabs, unsupported URLs and Chrome Web Store pages. Duplicate URLs
   remain separate tabs. The display omits credentials, query strings and fragments.
2. [popup.js](popup/popup.js) creates rows using text nodes and requests access
   only on a button click. It listens to tab and permission changes while open,
   waits 180 ms for bursts of events and runs up to four page reads per scan.
3. [content.js](content/content.js) runs in the top frame of approved pages.
   It reads a description of up to 320 characters and up to six distinct visible
   H1–H3 headings of 120 characters each. It skips form and editable headings.
   A missing response after three seconds leaves the tab available by title.
4. [worker-check.js](popup/worker-check.js) still checks [background.js](background.js)
   separately. **Worker connected** confirms extension messaging only.
5. [preview.js](services/preview.js) selects the allowed fields, posts JSON to
   loopback and verifies that each submitted ID appears exactly once.
   The popup matches IDs to titles in scan order and renders names as text.
6. [grouping.js](services/grouping.js) runs native actions in the worker.
   It checks the target window again before each group, uses
   [Chrome tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs)
   for membership and [tabGroups](https://developer.chrome.com/docs/extensions/reference/api/tabGroups)
   for title and color. The nine colors cycle for a tenth group. The worker
   records each completed group in session storage and uses its ID for undo.

See Chrome's [optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
and [script injection](https://developer.chrome.com/docs/extensions/reference/api/scripting) references.

## Recover a page that needs a refresh

Save your edits and click **Scan & repair tabs** once. Keep the popup open.
After a failed read and retry, a background tab can reload once. Frozen pages
are excluded. TabMind checks the tab is still in the same window at
the same URL and skips active, selected, audible and pinned pages. A detected
login field pauses extraction. An unreachable page may contain unsaved inputs
that TabMind cannot detect. Normal automatic reads never trigger this repair.

**Restricted** means Chrome denied access. **No metadata** means the reader
ran but found no supported text. Neither triggers a reload. The previous
**Title only** label is now reserved for missing host permission.

## Cache contract for developers

[metadataCache.js](services/metadataCache.js) stores one entry per tab ID. A
fingerprint of the full URL distinguishes routes on the same host. The worker
checks site access before reuse and cancels stale writes during invalidation.
Both fresh and cached results expose `description` and `headings` for the
group preview. Take the title and hostname from the current eligible
tab. A missing cache entry is valid. Never attempt to extract form values.
