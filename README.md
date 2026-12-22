# TabMind

Group related tabs in desktop Chrome, even when they come from different websites.
Preview suggestions, organize your window into color-coded groups and undo your
last grouping. Both the download and the unpacked extension use JavaScript
in Chrome by default. No account, Python installation or server is required.

**[Download TabMind for Chrome](https://tabmind-by-yash.vercel.app/TabMind.zip)**
· [Try the demo](https://tabmind-by-yash.vercel.app/)
· [First steps and troubleshooting](docs/GETTING_STARTED.md)

**Want groups to form automatically?** Open **Settings → Grouping preferences**,
enable **Automatically group tabs** and save. Two related tabs can create a
group after four seconds. Future matches join one at a time. If you upgraded,
set **Ungrouped tabs needed to start** to **2** and **Minimum tabs per group**
to **1** or **2**. TabMind keeps your previously saved limits.

Enable **Auto-merge & match tabs** if you also want to combine duplicate
groups, or if you only want matches to join existing groups.

Pause animations from the popup or preferences. Both screens
remember your choice and follow your device’s reduced-motion setting.

## Get started

1. Extract **TabMind.zip** into a folder you’ll keep.
2. Open `chrome://extensions`, turn on **Developer mode** and select **Load unpacked**.
3. Choose the extracted folder containing `manifest.json`.
4. Open TabMind from Chrome’s Extensions menu. Click **Preview groups**,
   expand a suggestion to check its tabs, then click **Organize tabs**.

![TabMind preview showing tabs grouped by project](docs/store/preview.png)

## Make it yours

Open **Settings → Grouping preferences** to choose colors, add project names,
exclude websites or turn on automatic grouping. Automatic grouping is off by
default. TabMind skips pinned and Incognito tabs. Automatic matching can
add new tabs to existing groups. Combining duplicate groups requires auto-merge.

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

To update, finish any pending Undo, replace the files in the existing folder
with the latest download and reload TabMind at `chrome://extensions`.

Already using the repository’s `extension` folder? Reload TabMind once in
`chrome://extensions` to switch to the new default. You can keep using the
same folder. [Learn about the optional Python setting](docs/GETTING_STARTED.md#optional-python-mode).

[Privacy policy](https://tabmind-by-yash.vercel.app/#privacy)
