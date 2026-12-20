# Chrome extension

This folder will become the directory you select in Chrome's **Load unpacked** dialog.
Wait until Phase 1 adds `manifest.json` and the popup before trying to load it.

The extension will collect text from eligible tabs, request topic suggestions from
the local Python service, and apply groups in Chrome. Keep browser permissions
and tab operations here. The Python service only needs the text and tab IDs.
