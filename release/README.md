# TabMind standalone edition

[Public site](https://tabmind-by-yash.vercel.app/) · [Chrome ZIP](https://tabmind-by-yash.vercel.app/TabMind.zip)

The public demo takes up to 50 manually entered titles. The Chrome ZIP
supports up to 500 eligible tabs. The download includes extension code and
assets. The repository, virtual environment, private data, test output and
Python service are outside the deployment. No tab content is posted to Vercel.

## Build from the repository root

```powershell
.\.venv\Scripts\python.exe release/build.py
node --test tests/*.test.mjs
```

The script uses Git and the Python standard library. It copies the static
demo, packages the tracked extension files with manifest.json at the ZIP
root, substitutes site/engine.js for the development HTTP client and adapts
instructions for offline use. The browser engine scores sparse words and
phrases, fits K-Means from two deterministic starts and selects a positive
silhouette score. A small topic dictionary and project preferences supply labels.
The settings, exclusions, tab protection and Undo logic are shared.

Test the unpacked ZIP with Python stopped in a separate Chrome profile.
Preview six titles from the demo, apply the groups and undo. For updates,
publish only index.html, style.css, demo.js, engine.js, icon.png and
TabMind.zip from dist/public to the Vercel project tabmind-by-yash. This
deployment is manual. Verify the public download matches the local ZIP.
Users must replace their extracted files and reload the extension to update.
