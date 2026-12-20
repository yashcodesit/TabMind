# TabMind

TabMind is a Chrome extension in development that will group open tabs by what
you're doing. A React tutorial on YouTube could sit beside the React docs,
while a music video from the same site stays in Entertainment.

**Phase 0 · Developer setup** — You can prepare and check the Python environment
today. The extension and local server aren't runnable yet. The first Chrome
popup is [next on the roadmap](docs/ROADMAP.md).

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
running when you organize tabs. Phase 0 reads no browser data.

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

### 2. Install the dependencies

Run these commands from the project root. The virtual environment keeps
TabMind's packages separate from other Python projects.

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r backend\requirements.txt
```

### 3. Check your setup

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
