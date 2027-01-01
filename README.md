# TabMind – Free browser tab manager for Chrome, Edge and Brave

TabMind groups open tabs by topic and lets you search across browser windows. It uses TF-IDF and K-Means clustering on your device. A React tutorial on YouTube can sit beside the React docs while a music video stays in Entertainment.

**Find an open tab** — Open TabMind and type a title or site name. Results include pinned and grouped tabs across your regular windows, even on sites excluded from grouping. Click a result or use ↑ and ↓, then Enter. Esc clears the search. Search runs locally and doesn't save your query.

[![Watch TabMind organize real Chrome tabs in 54 seconds](release/site/poster.jpg)](https://tabmind-by-yash.vercel.app/watch)

**[Watch the 54-second walkthrough](https://tabmind-by-yash.vercel.app/watch)**

Watch a YouTube tab leave the Python group when the video changes to music, then rejoin when the lesson returns. Both videos play on the website before you install anything.

**[Download TabMind.zip](https://tabmind-by-yash.vercel.app/TabMind.zip)** · [Try the demo](https://tabmind-by-yash.vercel.app/) · [See the installation steps](https://tabmind-by-yash.vercel.app/install)

Tested on Windows with **Google Chrome, Microsoft Edge and Brave**. The same ZIP works in all three. Grouping runs on your device. No account, server or Python setup required.

## Install in three steps

1. **Unzip the download.** Right-click `TabMind.zip`, choose **Extract All** and keep the extracted folder.
2. **Open Extensions.** Copy the address for your browser from the table below, paste it into the address bar and press **Enter**.
3. **Add TabMind.** Turn on **Developer mode**, click **Load unpacked** and select the folder containing `manifest.json`.

| Browser | Address |
| --- | --- |
| Google Chrome | `chrome://extensions` |
| Microsoft Edge | `edge://extensions` |
| Brave | `brave://extensions` |

**Already have tabs open?** TabMind starts immediately. It can group open tabs and merge same-name groups, including numbered copies. It skips pinned tabs and private windows.

## Try it

Open [React state](https://react.dev/reference/react/useState) and [React effects](https://react.dev/reference/react/useEffect) in separate tabs in the same window. Wait about four seconds. Look for a colored group in your tab bar.

- **Open another related page** and it can join the group automatically.
- **Switch topics** and a tab can leave its group without closing.
- **Undo a change** from the Extensions menu → TabMind → **Undo last grouping**. This also pauses automation in that window. Click **Resume** to restart.
- **Change the defaults** in TabMind → **Settings → Grouping preferences**. Exclude sites, add project names or turn off both automation switches.

![TabMind preview showing suggested groups](docs/store/preview.png)

## Update TabMind

When you see **NEW**, finish any Undo first. Click **Update now** and keep TabMind open until the download starts. Extract the ZIP over your existing folder. Return to Extensions using the table above and click the reload arrow on TabMind.

## Privacy and help

Tab titles are enough for grouping. Optional website access adds headings and descriptions. Save edits before using **Scan & repair** or **Reload pages**. Update checks contact Vercel without sending tab data.

[First steps and troubleshooting](docs/GETTING_STARTED.md) · [Optional Python setup for developers](docs/GETTING_STARTED.md#optional-python-mode) · [Privacy policy](https://tabmind-by-yash.vercel.app/privacy) · [Security](SECURITY.md)
