# TabMind

TabMind is a Chrome extension in development that will group open tabs by what
you're doing. A React tutorial on YouTube could sit beside the React docs,
while a music video from the same site stays in Entertainment.

**v0.2.0 · Interactive demo** — Explore 40 sample tabs in five suggested groups.
Try organizing and undoing without changing your browser. The topics and titles
are examples. Real tab collection and ML are [on the roadmap](docs/ROADMAP.md).

| Light | Dark |
| --- | --- |
| ![Sample groups in light mode](docs/screenshots/dashboard.png) | ![Sample groups in dark mode](docs/screenshots/dashboard-dark.png) |

## Try it in Chrome

1. Download and extract this repository or use your local clone.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the **extension** folder containing `manifest.json`.
   Already loaded TabMind? Click the reload arrow on its card instead.
4. Open Chrome's puzzle-piece menu and select **TabMind**. Pin it for quicker access.
5. Open **React Development** to see its 12 titles. Use **Expand all** to browse every group.
6. Click **Organize tabs**, wait for **5 sample groups created**, then click **Undo**.
7. Open the sliders at the top right to change themes or turn off sample tabs.
   Only your theme is saved when you close the popup.

No Python server, build step or account is needed to run this popup.
See the [Chrome testing guide](extension/README.md) for help with errors.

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

The plan uses free tools and a Python service running on your computer.
No paid AI key or cloud hosting is required. You'll need the local service
running for future ML grouping. Version 0.2.0 requests no browser permissions
and reads no tabs.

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
the repository root. All three tests should pass without installing npm packages.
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
