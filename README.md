# TabMind

Group related tabs in desktop Chrome, even when they come from different websites.
Preview suggestions, organize your window into color-coded groups and undo your
last grouping. Both the download and the unpacked extension use JavaScript
in Chrome by default. No account, Python installation or server is required.

**[Download TabMind for Chrome](https://tabmind-by-yash.vercel.app/TabMind.zip)**
· [Try the demo](https://tabmind-by-yash.vercel.app/)
· [First steps and troubleshooting](docs/GETTING_STARTED.md)

**Want new tabs to join existing groups?** Open **Settings → Grouping preferences**,
turn on **Auto-merge & match tabs** and save. A React tutorial on YouTube
can join your React group, while a concert on the same site goes to Entertainment.
TabMind also combines duplicate groups in each window. If you enabled
auto-merge in v1.3.0, your setting carries over.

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
default. TabMind skips pinned and Incognito tabs. Existing groups stay
protected unless you enable auto-merge.

**Undo last grouping** remembers one action per window during the current
session. If you rearrange tabs afterward, Chrome may keep your changes
instead of restoring the original order.

## Privacy and updates

Title-only previews work without website access. Optional site access lets
TabMind read descriptions and headings. Choose **Settings → Remove web access**
to revoke it. Save your edits before using **Scan & repair** or **Reload pages**.

To update, finish any pending Undo, replace the files in the existing folder
with the latest download and reload TabMind at `chrome://extensions`.

Already using the repository’s `extension` folder? Reload TabMind once in
`chrome://extensions` to switch to the new default. You can keep using the
same folder. [Learn about the optional Python setting](docs/GETTING_STARTED.md#optional-python-mode).

[Privacy policy](https://tabmind-by-yash.vercel.app/#privacy)
