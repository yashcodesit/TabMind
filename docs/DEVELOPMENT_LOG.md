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

## Phase 1 · Chrome foundation (v0.1.0)

### 1. Build the popup and worker

Commit `d251142` added the following files under `extension/`.

| File | Purpose |
| --- | --- |
| `manifest.json` | Register the toolbar popup, version, icons and worker without requesting tab access. |
| `background.js` | Respond to connection checks from TabMind. |
| `popup/popup.html` | Provide a heading, live status region and retry button. |
| `popup/popup.css` | Make connection states readable and keyboard focus visible. |
| `popup/popup.js` | Display the version, check on open and handle retries and errors. |
| `assets/icons/icon16.png`, `icon48.png`, `icon128.png` | Supply the same TabMind mark at three sizes for Chrome. |

### 2. Verify the foundation

Commit `6c0c313` added [Node tests](../tests/extension.test.mjs). Both passed
with Node 24. They check manifest resources, icon dimensions and simulated
messaging, including a failed request and successful retry.

In an isolated headless Chrome 159 profile, the unpacked extension registered
its worker. Opening the popup page and clicking **Run check** both produced
the connected state without popup script errors. This test opened the extension
page directly. Use the [manual checklist](../extension/README.md) to verify
toolbar pinning and popup placement in a regular browser window.

### 3. Update documentation

Updated the root README with Chrome setup and a [real popup capture](screenshots/popup.png),
replaced the extension placeholder with testing and troubleshooting steps,
checked Phase 1 in the roadmap and recorded results here.
Next comes the dashboard. Tab collection and Python integration remain separate phases.

## How to record the next task

Record the phase and goal, list each file added or modified and why, then
include the checks run, results, remaining limitations and next step.
Use `git log --oneline --stat` to see which files belong to each commit.
