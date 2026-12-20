# Development log

## Phase 0 · Project setup

### 1. Initialize version control

Started with an empty directory, initialized `main` and connected the private
GitHub repository as `origin`. Git stores this configuration in the local
`.git/` directory. A clone automatically gets its own Git metadata.

### 2. Separate browser and Python responsibilities

Commit `66f3ca3` added three files.

| New file | Contents and reason |
| --- | --- |
| [../.gitignore](../.gitignore) | Excludes generated packages, local configuration, keys and private tab exports to keep commits focused on source files. |
| [../extension/README.md](../extension/README.md) | Explains the Chrome folder and why it needs a manifest before loading. |
| [../backend/requirements.txt](../backend/requirements.txt) | Lists FastAPI, Pydantic and Uvicorn for the API, NumPy and scikit-learn for ML, and pytest for tests. Version ranges allow compatible updates. |

### 3. Prepare the local Python environment

Created `.venv/` with Python 3.12.13 and installed 27 packages including
indirect dependencies. The environment is generated locally and excluded
from Git. Follow the [quick start](../README.md) to rebuild it.

### 4. Document the project

The documentation commit adds [the main README](../README.md) for users
and developers, [the roadmap](ROADMAP.md) to track deliverables, and this
log to explain changes. No existing source files needed modification.

### Verification

- Check dependency compatibility and run the imports in the quick start.
- Confirm `git check-ignore .venv/Scripts/python.exe .env data/private/tabs.json` lists all three paths.
- Check local Markdown links and run `git diff --cached --check` before committing.
- After pushing, compare `git rev-parse HEAD` with `git ls-remote origin refs/heads/main`.

Chrome and API testing start when those components exist.

## How to record the next task

Record the phase and goal, list each file added or modified and why, then
include the checks run, results, remaining limitations and next step.
Use `git log --oneline --stat` to see which files belong to each commit.
