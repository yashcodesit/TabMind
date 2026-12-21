# Chrome Web Store draft · TabMind 0.14.0

The website distributes the standalone ZIP. No store submission has been made.

## Listing copy

**TabMind — Group tabs by topic**

Preview related tabs, turn them into color-coded Chrome groups and undo
your latest grouping. Start with titles alone. No account or backend needed.

TabMind uses the words in open tabs to find related work across websites.
Review each group before organizing, or enable automatic grouping in
preferences. Choose group colors, set size limits, exclude sites and add
recurring project names. Existing groups and pinned tabs stay untouched.

Grouping runs in your browser. Optional website access adds descriptions
and headings. Pages with generic titles can be hard to classify. Suggestions
are strongest for English topics. Preview supports up to 500 eligible tabs
per window. Undo remembers the most recent operation per window for the
current session and can skip order restoration after manual edits.

## Assets and links

- [Release ZIP](https://tabmind-by-yash.vercel.app/TabMind.zip) and
  [public privacy policy](https://tabmind-by-yash.vercel.app/#privacy)
- [128 px icon](../../extension/assets/icons/icon128.png)
- [Dark settings](preferences.png) and [light settings](preferences-light.png)
  at 1280 × 800. The [popup capture](preview.png) is for the user guide.
- Review the official [listing guidance](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
  and [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
  before submitting. Choose a current publisher contact and support channel.

## Permission review

The single purpose is organizing open tabs into native groups.

| Permission | Why the packaged build needs it |
| --- | --- |
| tabs | Read eligible titles, URLs and tab state, create groups, restore order and support explicit repairs. |
| tabGroups | Set the title and color of a Chrome group. |
| scripting | Run the packaged top-frame metadata reader on permitted sites. |
| storage | Keep preferences locally and temporary metadata and Undo records in session storage. |
| Optional HTTP and HTTPS hosts | Read descriptions and headings for a selected site or across sites with permission. |

The standalone build embeds the engine and keyword list. It has no remote
model, analytics endpoint or account. The developer edition uses a local
Python API and must not be uploaded in place of the ZIP. The review checked
source, package contents and default permissions. It was not an independent
security audit. Incognito tabs are skipped. Login detection can miss custom
or embedded forms. Visible text and group labels may contain private data.
Chrome and sites still make their own network requests, including on reload.

## Reproduce the release check

Use Node 24, desktop Chrome and the repository's Python environment.
These PowerShell commands regenerate the captures in a disposable profile.
Leave PUBLIC_PAGES unset for the local-only fixture. Setting it to 1 opens
four live documentation pages whose titles or availability may change.

```powershell
.\.venv\Scripts\python.exe release/build.py
.\.venv\Scripts\python.exe release/verify.py
npm install --prefix dist/browser-tools puppeteer-core@24.43.1 --no-audit --no-fund
$env:NODE_PATH = (Resolve-Path dist/browser-tools/node_modules).Path
$env:PACK = Join-Path $env:TEMP ("tabmind-check-" + [guid]::NewGuid())
Expand-Archive dist/public/TabMind.zip -DestinationPath $env:PACK
$env:PUBLIC_PAGES = "1"
node release/check-chrome.cjs
```

The Windows release check passed with zero initial host grants and automation
off. It separated OrbitLab and North-Bay, applied groups and restored exact
order. It also separated two React and two Python documentation pages from
their live titles. This small check does not estimate overall accuracy.

Before a stable release, check Chrome's actual optional permission dialogs
in a disposable profile. Grant one site, revoke it, grant all sites and
confirm sleeping tabs remain asleep until repair. Test a login gate with
dummy data, review the final publisher disclosures and confirm store terms.
