# TabMind

Group related tabs in desktop Chrome, even when they come from different websites.
Preview suggestions, organize your window into color-coded groups and undo your
last grouping. Both the download and the unpacked extension use JavaScript
in Chrome by default. No account, Python installation or server is required.

**[Download TabMind for Chrome](https://tabmind-by-yash.vercel.app/TabMind.zip)**
· [Try the demo](https://tabmind-by-yash.vercel.app/)
· [First steps and troubleshooting](docs/GETTING_STARTED.md)

**Automatic from installation.** Two related tabs can form a group after
about four seconds. Future matches join one at a time. TabMind also combines
same-name groups, including numbered copies, within each window. This applies
to tabs and groups already open when you install.

When a tab changes topic, TabMind can remove just that tab from its
group without closing it. For example, switching from a concert to a
Python lesson on YouTube takes the lesson out of Entertainment.
Ambiguous titles stay put. Use **Undo last grouping** to restore membership
and pause automation in that window.

Pause animations from the popup or preferences. Both screens
remember your choice and follow your device’s reduced-motion setting.

## Get started

1. Extract **TabMind.zip** into a folder you’ll keep.
2. Open `chrome://extensions`, turn on **Developer mode** and select **Load unpacked**.
3. Choose the extracted folder containing `manifest.json`.
4. Open two related pages and wait a few seconds. Open TabMind to pause
   automation, undo the last action or preview remaining ungrouped tabs.

![TabMind preview showing tabs grouped by project](docs/store/preview.png)

## Make it yours

Open **Settings → Grouping preferences** to choose colors, add project names,
exclude websites or switch off either automation feature. Both switches
start on and both minimums start at 2. Updates keep saved choices. To use
the new defaults on an older profile, set both switches on and both minimums
to 2, then save. TabMind skips pinned and Incognito tabs.

**Undo last grouping** remembers up to five actions per window during the current
session. If you rearrange tabs afterward, Chrome may keep your changes
instead of restoring the original order.

## Privacy and updates

Title-only previews work without website access. Optional site access lets
TabMind read descriptions and headings. Choose **Settings → Remove web access**
to revoke it. **Grouping preferences → Privacy and website access** lets you
remove individual grants, disable background reads or caching, protect sites
from reloads and clear TabMind data. Strict privacy uses local title-based
previews and gives new groups generic names. See [security guidance](SECURITY.md).

Save your edits before using **Scan & repair** or **Reload pages**.

Starting in v1.6.0, TabMind checks Vercel at installation, Chrome startup
and every six hours. **Check for updates** runs a check immediately.
The request sends no tab titles, page details, cookies or installed version.
Vercel receives normal network information such as your IP address.

When you see **NEW** on the toolbar or **Update available** in TabMind,
click **Update now** and keep the popup open until the download starts.
TabMind checks the ZIP against the published SHA-256 checksum. Finish any
pending Undo, extract over the existing folder and reload TabMind at
`chrome://extensions`. Chrome requires these last steps for unpacked installs.
Older versions need a one-time manual download to start seeing notifications.

Already using the repository’s `extension` folder? Reload TabMind once in
`chrome://extensions` to switch to the new default. You can keep using the
same folder. [Learn about the optional Python setting](docs/GETTING_STARTED.md#optional-python-mode).

[Privacy policy](https://tabmind-by-yash.vercel.app/#privacy)
