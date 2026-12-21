# TabMind

TabMind is a Chrome extension in development that will group open tabs by what
you're doing. A React tutorial on YouTube could sit beside the React docs,
while a music video from the same site stays in Entertainment.

**Phase 8 · Local API v0.8.0** — Group up to 500 submitted tabs using TF-IDF
and K-Means. TabMind suggests names like **React Development** or **FlowPilot**
from shared keywords. [Try your own project spelling](docs/API.md#test-group-names).
The Chrome extension still works independently and sends no tabs to the server.

**Chrome extension v0.3.5** — TabMind remembers the last successful scan
of each approved page for the browser session. When Chrome freezes a tab,
expand its **Cached** row to see the description, headings and time of the last
read. The page stays asleep. The popup lists tabs in the current window.

![A frozen test page with cached React headings](docs/screenshots/cached.png)

If a tab was already frozen before TabMind could read it, its title and site
remain available. TabMind tries again when the page resumes. Showing suggestions
in the popup and applying native groups are [later milestones](docs/ROADMAP.md).

## Try it in Chrome

1. Open `chrome://extensions` and reload TabMind. For a new install, enable
   Developer mode and load the unpacked `extension` folder.
2. Click **Enable auto-scan on all sites** and review Chrome’s permission prompt.
   Individual site access remains available if you prefer.
3. Open TabMind to see the latest scan. **Scan & repair tabs** leaves frozen
   tabs and cached discarded tabs alone. Save edits before repair because
   other unreadable background pages may reload.
4. To reload readable pages in bulk, save your work first. Open the sliders, click
   **Reload pages** and confirm. This can interrupt work or resubmit forms.
5. Use **Remove web access** in Settings to revoke web permissions, including
   individual site grants. See the [Chrome checklist](extension/README.md).

## How it will work

1. Click **Organize Tabs** in Chrome.
2. Preview suggested groups based on titles, descriptions and headings from accessible pages.
3. Apply the groups in Chrome or undo the changes.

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
Removing a site permission clears the entire cache. TabMind sends no page
data to a server. Chrome remembers permissions separately.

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

With Node.js 24 installed, run `node --test tests/extension.test.mjs` from
the repository root. All 14 tests should pass without installing npm packages.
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

Keep the terminal open and visit [Swagger UI](http://127.0.0.1:8000/docs).
Expand **POST /cluster**, click **Try it out**, then **Execute**. The example
returns **React Development**, **Shopping** and **Job Applications** with two
tabs each and a silhouette score of 0.294415. Labels may reveal private words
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
