# TabMind

TabMind is a Chrome extension in development that will group open tabs by what
you're doing. A React tutorial on YouTube could sit beside the React docs,
while a music video from the same site stays in Entertainment.

**v0.3.3 · Automatic scanning** — Give Chrome one approval for eligible HTTP
and HTTPS sites. TabMind scans loaded tabs across windows on approval and
rescans pages as they finish loading or become active. The popup lists the current window.

## Try it in Chrome

1. Open `chrome://extensions` and reload TabMind. For a new install, enable
   Developer mode and load the unpacked `extension` folder.
2. Click **Enable auto-scan on all sites** and review Chrome’s permission prompt.
   Individual site access remains available if you prefer.
3. **Scan & repair tabs** restores sleeping tabs and retries unreadable pages in this window. Save edits before clicking. Eligible unresponsive background pages may reload once. Keep the popup open until the scan finishes.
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

These examples illustrate the goal. The planned model uses TF-IDF to score
distinctive words and phrases, then K-Means to group tabs with similar scores.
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
Extracted results are cached in worker memory for up to 15 seconds. TabMind
does not send them to a server or save them to disk. Chrome remembers permissions.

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
the repository root. All ten tests should pass without installing npm packages.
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
