# TabMind

TabMind is a Chrome extension in development that will group open tabs by what
you're doing. A React tutorial on YouTube could sit beside the React docs,
while a music video from the same site stays in Entertainment.

**v0.3.0 · Live tabs** — Browse the unpinned web tabs in your current Chrome
window. Expand a tab to see its address and optionally read page details.
Automatic grouping is [planned for later phases](docs/ROADMAP.md).

| Before site access | After site access |
| --- | --- |
| ![Live tab titles](docs/screenshots/live-tabs.png) | ![Description and headings](docs/screenshots/live-details.png) |

Screenshots use controlled test pages to keep personal browsing data private.

## Try it in Chrome

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the **extension** folder. For an existing
   install, reload its card and review the new permission notice.
3. Open a few web pages, click TabMind and expand a tab.
4. Choose **Allow site access** if you want its description and headings.
   You can keep using titles without granting access.
5. Use **Refresh tabs** to rescan. Open the sliders to change themes.

No Python server, build step or account is needed. See the
[Chrome test checklist](extension/README.md) for expected results and troubleshooting.

## How it will work

1. Click **Organize Tabs** in Chrome.
2. Preview suggested groups based on titles, descriptions and headings from accessible pages.
3. Apply the groups in Chrome or undo the changes.

| Example tabs | Suggested group |
| --- | --- |
| React Hooks tutorial, component docs, JSX examples | React Development |
| Internship listings, résumé guide, company careers page | Job Applications |
| Headphone reviews, product listings, shopping cart | Shopping |

These examples illustrate the goal. The planned model uses TF-IDF to score
distinctive words and phrases, then K-Means to group tabs with similar scores.
Pages that use different words for the same topic can be harder to match.

## Cost and privacy

TabMind uses free tools. Version 0.3.0 runs entirely in the popup and approved
pages. It never sends browsing data to a server or saves tab records.
Your theme is saved locally and Chrome manages site grants.

| Access | Why it is needed |
| --- | --- |
| `tabs` | Read titles and URLs in the current window. Chrome may display a browsing history warning. |
| `scripting` | Run a local metadata reader on approved pages. |
| Optional HTTP and HTTPS hosts | Request the selected scheme and hostname across paths and ports. Approval can persist and applies to other eligible tabs on that site. |

Pinned tabs, Chrome pages, local files and the Chrome Web Store are skipped.
Titles, paths and page text can contain private information. Only allow sites
you trust and avoid sharing personal screenshots. See the
[site access guide](extension/README.md) to revoke access.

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
the repository root. All five tests should pass without installing npm packages.
Then try the Chrome steps above to check real browser messaging.

### 3. Install Python dependencies for future backend work (optional)

Run these commands from the project root. The virtual environment keeps
TabMind's packages separate from other Python projects.

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r backend\requirements.txt
```

### 4. Check your Python setup

```powershell
uv pip check --python .venv\Scripts\python.exe
.\.venv\Scripts\python.exe -c "import fastapi, pydantic, uvicorn, numpy, pytest, sklearn; from sklearn.cluster import KMeans; from sklearn.feature_extraction.text import TfidfVectorizer; print(sklearn.__version__)"
```

Look for a successful dependency check and a scikit-learn version number.
You don't need to activate the environment. If Python can't find a module,
run the install command again from the folder containing this README.

## Where to start reading

| File | What you'll find |
| --- | --- |
| [Extension notes](extension/README.md) | What runs inside Chrome and when you can load it |
| [Python requirements](backend/requirements.txt) | API, machine learning and testing packages |
| [Roadmap](docs/ROADMAP.md) | What each phase will deliver |
| [Development log](docs/DEVELOPMENT_LOG.md) | Files changed, reasons and verification steps |
| [Git exclusions](.gitignore) | Local files kept out of commits |

Use synthetic examples in tests and screenshots. Keep any personal tab exports
under `data/private/` and check `git status` before committing.
