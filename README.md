# TabMind

**[Try the live demo](https://tabmind-by-yash.vercel.app/) · [Download the Chrome extension](https://tabmind-by-yash.vercel.app/TabMind.zip)**

For the standalone edition, extract the ZIP to a folder you will keep.
In desktop Chrome open `chrome://extensions`, enable **Developer mode**,
click **Load unpacked**, and select the folder containing `manifest.json`.
Click TabMind → **Preview groups** → **Organize tabs**. No Python setup
or account is required. This download is manually installed and updated.
The demo uses typed or pasted titles. Install the extension to manage real tabs.

[First-run guide with screenshots](docs/GETTING_STARTED.md) ·
[Standalone privacy policy](https://tabmind-by-yash.vercel.app/#privacy) ·
[Release checks and store materials](docs/store/README.md)

### Stable release · v1.0.0

[Release notes](release/notes/v1.0.0.md) ·
[Versioned GitHub downloads](https://github.com/yashcodesit/TabMind/releases/tag/v1.0.0)

Choose **TabMind.zip** for Chrome. The download at the top of this page is
public. GitHub assets require repository access. The versioned release
includes **SHA256SUMS.txt** to verify the ZIP. In Windows PowerShell run
`Get-FileHash .\TabMind.zip` and compare the SHA-256 value ignoring case.
Repair rechecks site access and tab state before waking a discarded page.

Project names can now guide clustering. Add two names under **Grouping
preferences** and open at least two tabs per project with those names in
their titles. TabMind can distinguish projects even when both use the same
tools. A site access grant enables scanning. Repair is a separate action.
Incognito tabs are skipped and URLs in page text are masked before caching.

The public build runs a JavaScript implementation of TF-IDF, K-Means and
silhouette scoring on the device. It uses different initialization and
keyword rules, so results can differ from the scikit-learn developer build.
[Release notes and build steps](release/README.md).

### How updates reach users

Every push to `main` runs the Python and JavaScript tests in GitHub Actions.
After tests and package checks pass, Vercel publishes the website and ZIP
at the same links. See the [live revision and ZIP checksum](https://tabmind-by-yash.vercel.app/release.json)
or [follow a release](release/README.md#automatic-deployment).
To update an unpacked installation, replace the files in its existing folder
with the new download and reload TabMind at `chrome://extensions`. This clears
session data, including Undo.

TabMind suggests groups for the tabs in your current Chrome window. A React
tutorial on YouTube could sit beside the React docs, while a music video
from the same site stays in Entertainment.

### Phase 13 · Grouping and Undo

With 500 synthetic tabs, Chrome's title-only matched accuracy rose from
**32.0% to 80.0%**. Mixed metadata reached **94.0%**. The English vocabulary
overlaps the five benchmark tasks, so real browsing results may differ.
Undo restored the order of 500 discarded tabs in **10.48 seconds**, down
from 19.04 seconds in the previous run.
[Compare all sizes and reproduce the tests](docs/evaluation/phase13/README.md).

### Developer edition · Chrome and local API v1.0.0

[Start the local API](#developer-quick-start),
open TabMind and click **Preview groups**. Review the suggestions, then click
**Organize tabs** to create colored groups in Chrome. Pinned tabs and existing
groups are skipped. Reopen TabMind in the same window for **Undo last grouping**.

![Review the six test tabs before organizing](docs/screenshots/organize.png)

### Make it yours

Click the sliders in the popup, then **Grouping preferences**. Exclude websites,
choose colors, set group size limits and add preferred project spellings.
Click **Save preferences**. Settings stay in this Chrome profile.

**Automatic grouping is off by default.** If you turn it on, a page load can
trigger native grouping in that window without a preview. Keep the local API
running for the developer edition. **Pause** affects one window. Undo also pauses it until you resume
or end the session. [See defaults and test steps](extension/README.md#grouping-preferences).

![TabMind preferences with an example exclusion, project and two colors](docs/screenshots/preferences.png)

**Frozen tabs** — TabMind remembers the last successful scan
of each approved page for the browser session. When Chrome freezes a tab,
expand its **Cached** row to see the description, headings and time of the last
read. The page stays asleep. The popup lists tabs in the current window.

![A frozen test page with cached React headings](docs/screenshots/cached.png)

If a tab was already frozen before TabMind could read it, its title and site
remain available. TabMind tries again when the page resumes.

## Try the developer edition in Chrome

1. Open `chrome://extensions` and reload TabMind. For a new install, enable
   Developer mode and load the unpacked `extension` folder.
2. For suggestions, start the [backend](#3-install-the-backend) and open a few
   related pages in the same window. Wait for the scan, then click **Preview groups**.
   Titles alone work. To include descriptions and headings, grant access to
   individual sites or choose **Enable auto-scan on all sites**.
3. Review the group membership and click **Organize tabs**. The counter shows
   remaining eligible tabs, so it may drop to zero. Your grouped tabs stay open.
   [Test Undo](extension/README.md#organize-and-undo) before restarting Chrome
   or reloading the extension. Each window remembers its latest operation.
4. Open TabMind to see the latest scan. **Scan & repair tabs** leaves frozen
   tabs and cached discarded tabs alone. Save edits before repair because
   other unreadable background pages may reload.
5. To reload readable pages in bulk, save your work first. Open the sliders, click
   **Reload pages** and confirm. This can interrupt work or resubmit forms.
6. Use **Remove web access** in Settings to revoke web permissions, including
   individual site grants. See the [Chrome checklist](extension/README.md).

## Example suggestions

| Example tabs | Suggested group |
| --- | --- |
| React Hooks tutorial, component docs, JSX examples | React Development |
| Internship listings, résumé guide, company careers page | Job Applications |
| Headphone reviews, product listings, shopping cart | Shopping |

These examples illustrate the goal. The backend uses TF-IDF to score
distinctive words and phrases and K-Means to group similar vectors.
Pages that use different words for the same topic can be harder to match.

## Cost and privacy

TabMind runs locally. It never reads form field values or listens for typing.
When it detects a visible login or email field, it pauses extraction and retries
when the field disappears. It also rescans after navigation. Detection is
heuristic. Embedded or custom login screens may go undetected.

Chrome supplies tab titles and URLs through `tabs`. The UI shows origins only.
With `scripting` and optional host permission, TabMind can inspect descriptions
and headings. The all-sites grant includes future pages. Text containing @ is
masked, but ordinary page text may still include names or other personal data.
The storage permission lets TabMind keep the last description, up to six
headings, a timestamp and a URL fingerprint in Chrome's in-memory
`storage.session`. The cache omits raw URLs and tab titles. It survives
worker suspension and clears on browser restart or extension reload. Navigation,
pinning, detected login fields and tab closure invalidate a tab's snapshot.
Removing a site permission clears the entire cache. Chrome remembers permissions separately.

In the developer edition, **Preview groups** sends up to 500 tab IDs, display titles and available
descriptions and headings to the local Python process at `127.0.0.1:8000`.
The request excludes detected paused pages, URL fields, fingerprints and form
values. Titles may fall back to a hostname. Opt-in automatic grouping sends
the same data in the background. Requests also include any configured project
names and custom group cap. The exclusion list stays in Chrome. Changing that
list clears cached page metadata. Settings persist in `chrome.storage.local`.
Run your own trusted backend on that port. No cloud service or API key is needed.

The `tabGroups` permission lets TabMind name and color groups. Group names
can include private keywords and are visible in Chrome. Undo keeps only tab
and group IDs, order and pin flags in session storage. Undo works with Python
stopped. Later layout changes can prevent exact order restoration.

## Developer quick start

Use Git and [uv](https://docs.astral.sh/uv/getting-started/installation/).
The commands below use PowerShell on Windows. The first setup needs internet
access to download any missing packages or Python runtime.

### 1. Get the project

If you already have the project open, skip this step. Cloning requires access
to the GitHub repository.

```powershell
git clone https://github.com/yashcodesit/TabMind.git
cd TabMind
```

### 2. Test the extension

With Node.js 24 installed, run `node --test tests/*.test.mjs` from
the repository root. All 31 tests should pass without installing npm packages.
Then try the Chrome steps above to check real browser messaging.

### 3. Install the backend

Run these commands from the project root. The virtual environment keeps
TabMind's packages separate from other Python projects.

```powershell
if (!(Test-Path .venv\Scripts\python.exe)) { uv venv --python 3.12 .venv }
uv pip install --python .venv\Scripts\python.exe -r backend\requirements.txt
```

### 4. Test and start the API

```powershell
uv pip check --python .venv\Scripts\python.exe
.\.venv\Scripts\python.exe -m pytest backend/tests -q
.\.venv\Scripts\python.exe -m backend.app
```

Keep the terminal open. [Test the Chrome preview](extension/README.md#preview-real-tabs)
or visit [Swagger UI](http://127.0.0.1:8000/docs) for a separate API check.
Expand **POST /cluster**, click **Try it out**, then **Execute**. The example
returns **React Development**, **Shopping** and **Job Applications** with two
tabs each and a silhouette score of 0.608612. Labels may reveal private words
from your input. See the [API guide](docs/API.md) for the request,
response and fallback rules. Use **POST /preprocess** to inspect cleaned text
and **POST /vectorize** to inspect individual term weights.
Stop the server with **Ctrl+C**.

## Where to start reading

| File | What you'll find |
| --- | --- |
| [Extension notes](extension/README.md) | What runs inside Chrome and when you can load it |
| [Local API guide](docs/API.md) | Try valid and invalid requests in Chrome or PowerShell |
| [ML guide](docs/ML_EXPLAINED.md) | Trace text cleanup, TF-IDF, K-Means and group naming |
| [Python requirements](backend/requirements.txt) | API, machine learning and testing packages |
| [Roadmap](docs/ROADMAP.md) | What each phase will deliver |
| [Development log](docs/DEVELOPMENT_LOG.md) | Files changed, reasons and verification steps |
| [Git exclusions](.gitignore) | Local files kept out of commits |

Use synthetic examples in tests and screenshots. Keep any personal tab exports
under `data/private/` and check `git status` before committing.
