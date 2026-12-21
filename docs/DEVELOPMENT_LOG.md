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

## Phase 2 · Sample dashboard (v0.2.0)

### 1. Build the dashboard

Commit `ea5f21d` introduced the demo without adding browser permissions.

| File | Change and purpose |
| --- | --- |
| `extension/manifest.json` | Update version and description to identify the demo. |
| `extension/popup/sample.js` | Add five categories and 40 fictional tab titles so the UI works offline. |
| `extension/popup/popup.html` | Replace the diagnostic page with a summary, controls, group list, settings and footer. |
| `extension/popup/popup.css` | Style both themes, limit list height and respect reduced motion during loading. |
| `extension/popup/stack.svg` | Add a local illustration of stacked tabs. |
| `extension/popup/popup.js` | Compute counts, build rows, simulate organization and undo, and remember the theme. |
| `extension/popup/worker-check.js` | Move the existing worker check to the footer so its result stays separate from the simulated action. |
| `tests/extension.test.mjs` | Update the worker test and check the sample titles and scripts. |

### 2. Verify and explain the demo

All three Node tests passed. In an isolated headless Chrome 159 profile, the
popup page passed checks for counts, expansion, collapse, loading, undo, empty
data, theme persistence and worker retry. Toolbar placement was not tested.

Added [light](screenshots/dashboard.png) and [dark](screenshots/dashboard-dark.png)
captures to the [README](../README.md), updated the [Chrome checklist](../extension/README.md)
and marked Phase 2 complete in the [roadmap](ROADMAP.md). Phase 3 will introduce
real tab collection. This version never reads or modifies Chrome tabs.

## How to record the next task

Record the phase and goal, list each file added or modified and why, then
include the checks run, results, remaining limitations and next step.
Use `git log --oneline --stat` to see which files belong to each commit.

## Phase 3 · Live tabs (v0.3.0)

1. Updated `extension/manifest.json` with tabs, scripting and optional web hosts.
   Added `extension/services/tabService.js` for eligibility, safe display addresses
   and permission checks. Added `extension/content/content.js` for bounded metadata.
2. Removed `extension/popup/sample.js`. Replaced the simulated group workflow
   in `popup.html`, `popup.js` and `popup.css` with live rows, refresh controls,
   per-site consent and extraction status. Events stay in the popup so there is
   no continuous background collection. The existing worker check is unchanged.
3. Updated `tests/extension.test.mjs`. Five Node tests passed, covering resources,
   messaging, eligibility, denied or lost access and extraction limits.
4. In headless Chrome 159 the real extension showed titles, skipped pinned and
   internal pages and handled a simulated denial. A temporary copy preapproved
   for two synthetic hosts verified extraction, hidden and form exclusions,
   duplicate removal, missing metadata, live title changes and the empty state.
   The real permission dialog and toolbar placement remain manual checks.
5. Updated the main README, [Chrome checklist](../extension/README.md) and
   [roadmap](ROADMAP.md). Added [titles](screenshots/live-tabs.png) and
   [details](screenshots/live-details.png) screenshots from controlled pages.

Next comes the local API. No tab data is transmitted in this phase.

## Phase 3 follow-up · Automatic scanning (v0.3.1)

- Registered automatic.js as the module worker in manifest.json. It manages
  automatic scans, a short memory cache, and opt-in bulk reloads.
- Updated popup HTML, CSS and JS for all-site approval, rescan, reload and revocation.
- Updated content.js and tabService.js to pause around recognized login fields,
  retry on removal, mask email-like strings and omit URL paths.
- Updated the README, Chrome checklist and extension tests. All eight Node tests
  passed including 200 mocked tabs. Isolated Chrome with preapproved synthetic
  hosts resumed after a simulated login and reloaded three pages while skipping
  a fourth login screen. The native all-site prompt remains a manual check.

## v0.3.2 · Sleeping tab recovery

The old unavailable message grouped discarded, loading and inaccessible documents together.
The worker now distinguishes them and retries failed reads once. Scan all tabs starts
a shared recovery queue in services/restore.js for the current window. It restores
discarded pages in the background, leaving loaded pages alone. Chrome 159 testing
restored two discarded local pages and extracted all three without changing focus.

## v0.3.3 · Recover unreadable pages

- tabService.js separates restricted, navigating, timed out and missing page results.
  automatic.js detects frozen tabs, retries transient failures and delegates one
  deliberate recovery reload to restore.js. Navigation events never loop reloads.
- The popup shows scan progress and defers tab-change refreshes during scans.
  The manifest, README and extension guide describe the new release.
- Ten Node tests passed. In isolated Chrome, one of 32 synthetic tabs returned
  no response until refreshed. Only that tab reloaded and all 32 were extracted.
  No signed-in user sessions were tested.

## Phase 3.5 · Smart metadata caching (v0.3.5)

1. Commit `75e8f43` adds the storage permission in `manifest.json` and the
   session snapshot logic in `services/metadataCache.js`. Each snapshot belongs
   to one tab and URL. It holds bounded, redacted metadata and a timestamp.
2. `automatic.js` saves fresh reads, handles individually approved sites,
   invalidates stale entries and returns matching metadata while suspended.
   `services/restore.js` skips frozen pages and discarded tabs with cached details.
3. `popup/popup.js` shows a Cached badge and timestamp. `popup/popup.html`
   explains what repair does. No backend or group creation was added.
4. Commit `dc34c80` updates `tests/extension.test.mjs`. All 14 Node checks passed,
   including permission revocation, stale writes, redaction and fallback behavior.
5. In an isolated Chrome 159 profile with preapproved synthetic test pages,
   Chrome reported frozen=true after a wait longer than 15 seconds. Reopening
   the popup and running repair preserved the details with one total page load.
   Resuming, navigating on the same host, simulating a login and closing the tab
   confirmed replacement and removal. Permission revocation used a Node mock.
6. Updated the root guide, Chrome checklist and roadmap. The [popup capture](screenshots/cached.png)
   uses local test content. Existing frozen tabs need a first successful scan.

## Phase 4 · Local API (backend v0.4.0)

1. Commit `913479f` created the Python package in `backend/app`.
   `__init__.py` marks the package and `__main__.py` launches Uvicorn on
   127.0.0.1:8000. `config.py` holds the version, address and text limits.
   `schemas.py` validates fields and unique IDs. `main.py` exposes health and
   validation routes with local access checks and input-free error details.
   `backend/requirements.txt` adds fastapi-offline for local Swagger assets and
   HTTPX for in-memory tests.
2. Commit `65d6ba5` added `backend/tests/test_api.py`. All 27 backend tests and
   14 extension tests passed. This includes 200- and 500-tab batches, malformed
   JSON, duplicate IDs and rejected origins. Dependency checks passed.
3. Started Uvicorn temporarily. Chrome 159 executed the two-tab Swagger example
   with HTTP 200 and no external requests. An empty batch returned 422.
   PowerShell also verified both endpoints. Stopped the test server afterward.
4. Updated the [README](../README.md) and [roadmap](ROADMAP.md), added
   [API instructions](API.md) and checked local links. Chrome remains at v0.3.5.
   No tab transmission or ML grouping is enabled. Next comes text preprocessing.

## Phase 5 · Text preprocessing (backend v0.5.0)

1. Commit `f187316` adds `backend/app/ml/__init__.py` for the ML package and
   `preprocessing.py` for normalization, filtering and document construction.
   `schemas.py` defines the ID/text preview and usable count, `main.py` shares
   the pipeline across both POST routes, and `config.py` updates the API version.
2. Commit `cda5561` adds `test_preprocessing.py` for text and alignment cases
   and updates `test_api.py` for the preview, counts and validation rules.
   All 45 Python tests and 14 extension tests passed. No new dependencies.
3. Chrome executed the synthetic Swagger example against temporary Uvicorn.
   Both IDs and text strings matched the [guide](ML_EXPLAINED.md), and
   /cluster reported two usable documents. The test server was stopped.
4. Updated README, API guide and roadmap. The extension stays at v0.3.5.
   The API processes manually submitted batches. TF-IDF and grouping are pending.

## Phase 6 · TF-IDF (backend v0.6.0)

1. Commit `f29800f` adds `backend/app/ml/vectorizer.py` for request-local sparse
   vectors and nearest matches. `config.py` sets the 10,000-column and five-term
   preview limits. `schemas.py` defines preview fields. `main.py` adds /vectorize
   and counts nonzero rows at /cluster. `requirements.txt` declares SciPy directly
   because the implementation imports its CSR matrix type.
2. Commit `bf240b3` adds numerical checks in `test_vectorizer.py` and updates
   `test_api.py` for validation, metadata and empty rows. All 56 backend and
   14 extension tests passed. The dependency check also passed.
3. In Chrome, Swagger returned eight features and 0.224325 similarity for the
   React pair, matching the independent formula. Running Shoes had no neighbor.
   The temporary Uvicorn process was stopped.
4. Updated the main README, [API guide](API.md), [math walkthrough](ML_EXPLAINED.md)
   and roadmap. The extension remains v0.3.5. No real tab data was transmitted.
   K-Means is next. Similarity scores alone do not create browser groups.

## Phase 7 · K-Means (backend v0.7.0)

1. Commit `fa177f2` adds cluster_selection.py for seeded fits and silhouette
   comparison. clustering.py maps labels to original IDs. config.py sets
   the search cap, restarts and seed. schemas.py defines score fields and
   main.py connects /cluster to the ML pipeline.
2. Commit `e0358fe` adds test_clustering.py for numerical checks and edge cases
   and updates test_api.py for the new response, readiness and reproducibility.
   All 65 Python and 14 extension tests passed, including a 200-tab synthetic case.
3. Swagger in isolated Chrome returned three pairs with a mean silhouette of
   0.294415, matching the independent calculation. The test server was stopped.
4. Updated README, [API guide](API.md), [math guide](ML_EXPLAINED.md#phase-7)
   and roadmap. Chrome remains at v0.3.5. Topic names and browser integration
   are pending. No personal tabs were used.

## Phase 8 · Automatic group names (backend v0.8.0)

1. Commit `09e5c1c` adds ml/naming.py for shared keyword ranking, project
   spellings, topic rules and duplicate suffixes. ml/preprocessing.py shares
   text cleanup so capitalization can be recovered after filtering emails
   and URLs. ml/clustering.py assigns labels after membership is decided.
2. In the same commit, config.py sets the version and label limit. schemas.py
   validates optional project names and response labels. main.py passes titles
   and preferences to the naming step. test_api.py verifies the contract,
   unchanged group membership, private input handling and repeated topics.
3. Commit `6b5718b` adds test_naming.py for ranking, Unicode, fallbacks and
   collisions after truncation. All 82 Python and 14 extension tests passed.
4. Updated README, [API examples](API.md#test-group-names), [ML walkthrough](ML_EXPLAINED.md#phase-8)
   and roadmap. Verified health, docs availability and all three clustering
   examples over local HTTP with synthetic data. Stopped the temporary server.
   The extension remains independent at v0.3.5.

## Phase 9 · Preview real tabs (extension and backend v0.9.0)

1. Commit `519bc46` adds unpacked ID detection and an optional override in
   backend/app/config.py. main.py permits the matching browser origin for
   cluster previews. test_api.py checks preflight, the route boundary and the override.
2. Commit `aeb8390` updates manifest.json without adding permissions. The new
   services/preview.js selects fields, sends one request per click and checks
   ID coverage. popup.html adds preview and return controls. popup.css styles
   the group list in both themes. popup.js builds an ordered scan snapshot,
   renders suggestions and cancels outdated requests. tests/extension.test.mjs
   checks payloads, cancellation, malformed responses and retry.
3. All 84 Python and 18 JavaScript tests passed. In an isolated Chrome profile
   the unpacked popup sent six title-only test tabs to the local backend and
   showed three pairs. Verified offline recovery, expand all, return to details,
   tab closure, dark mode, pinning and an empty window. Automated tests cover
   cached and extracted fields. The temporary servers and profile were closed.
4. README.md includes [the Chrome capture](screenshots/preview.png).
   [Extension instructions](../extension/README.md#preview-real-tabs) cover
   manual testing. [API notes](API.md#extension-origin) explain origin setup.
   [Roadmap](ROADMAP.md) marks preview complete. Applying groups comes next.

## Phase 10 · Native groups (extension v0.10.0, API v0.9.0)

1. Commit `eea9b76` adds tabGroups in manifest.json. tabService.js filters
   existing groups and pins. automatic.js restricts actions to the popup
   and cleans up closed windows. services/grouping.js rechecks candidates,
   assigns colors and restores membership and order. metadataCache.js
   removes only metadata entries so cache cleanup preserves undo.
   tests/extension.test.mjs covers protected tabs, stale plans, later edits,
   interrupted updates and storage failure.
2. Commit `9a82578` adds the apply and undo controls in popup.html, updates
   colors in popup.css and connects popup.js to worker actions and session
   changes. The Python API and model are unchanged.
3. All 23 extension and 84 backend tests passed. In isolated Chrome, six
   interleaved test tabs produced three native groups. Verified a pin and
   an existing red group at the end and in the middle. Undo after reopening
   the popup restored every original index. A member later moved to the
   manual group stayed there on undo.
4. README.md and extension/README.md explain the workflow with organize.png
   and undo.png from Chrome. ROADMAP.md marks the milestone complete.

## Phase 11 · Preferences and automation (Chrome and API v0.11.0)

1. Commit `7497cfb` updates config.py, validates max_groups in schemas.py,
   forwards it through main.py and clustering.py and caps the candidate
   search in cluster_selection.py. test_api.py checks validation and ID coverage.
2. Commit `378c77b` registers the settings page in manifest.json and adds
   options/index.html, options.css, options.js and services/preferences.js.
   tabService.js and restore.js respect exclusions. preview.js sends project
   spellings and the cap and filters small groups. grouping.js checks the
   plan and applies the palette.
3. Commit `241da96` connects automatic.js to services/automation.js for
   opt-in grouping after page loads. popup.html, popup.css and popup.js add
   the settings link, status, pause and resume. tests/preferences.test.mjs
   covers filtering, settings, thresholds, requests and stale results.
4. All 85 Python and 29 JavaScript tests passed. In isolated Chrome with
   synthetic web tabs, confirmed persistence, a skipped hostname, a custom
   project label and three native groups cycling blue, pink and blue with
   the popup closed. Undo paused grouping. Verified Resume, a stopped API
   and saving defaults. No personal tabs or settings were changed.
5. README.md includes the [settings screenshot](screenshots/preferences.png).
   [Chrome guide](../extension/README.md#grouping-preferences), [API guide](API.md)
   and [roadmap](ROADMAP.md) describe the new behavior.

## Phase 11.5 · GitHub Actions and Vercel

1. Commit `a8a199d` makes release/build.py produce a stable ZIP across
   Windows and Linux. release/site/index.html displays the manifest version.
   release/verify.py checks the public files and references inside the ZIP.
2. Commit `88b03fd` adds .github/workflows/release.yml. Tests run before
   publishing a separate production branch through Vercel's Git integration.
3. The [first main run](https://github.com/yashcodesit/TabMind/actions/runs/50784609169)
   passed 31 JavaScript tests and 85 Python tests. All six public files matched
   the local build. The validator rejected a temporary copy without the engine.
4. README.md explains user updates, release/README.md covers operations and
   recovery, and ROADMAP.md records the completed automation milestone.

## Phase 12 — Performance and grouping accuracy

1. Commit `bc6f8fe` adds paired synthetic cases in evaluation/corpus.py,
   Chrome measurements in evaluation/chrome.cjs and API timing and scoring
   in evaluation/measure.py. backend/tests/test_evaluation.py checks the
   fixtures and scoring. All 91 Python and 31 JavaScript tests passed locally.
2. Commit `4dd26ff` adds evaluation/graphs.py and the [report and reproduction
   steps](evaluation/README.md). runs.csv records each case and summary.csv
   combines seeds. native.json records browser operations and memory.json
   records Python allocations. quality.png and performance.png show the results.
3. Commit `e342635` links both charts in release/site/index.html, styles
   the links in release/site/style.css and updates release/build.py and
   release/verify.py to package and check them. .github/workflows/release.yml
   verifies the published copies. release/README.md lists the public files.
4. README.md and ROADMAP.md link the findings. Mixed metadata helped at all
   five sizes. Undo restored tab order every time and took 19 seconds for
   500 discarded tabs. The extension code and version stayed unchanged.

## Phase 13 · Title grouping, automatic K and Undo

1. `687555e` updates extension/services/grouping.js. An unchanged window
   needs just one ungroup call. For one continuous block, Undo restores
   up to 64 IDs per move and checks the layout between batches. Interleaved
   protected tabs keep the original neighbor-based algorithm. Tests in
   tests/extension.test.mjs check both paths.
2. `4caeb10` adds backend/app/ml/topics.json and hints.py to connect related
   words. clustering.py enriches the matrix, cluster_selection.py discounts
   extra groups and naming.py uses majority clues for unnamed groups.
   release/site/engine.js implements the same rules in Chrome. release/build.py
   embeds the dictionary for offline use. backend/app/config.py and
   extension/manifest.json identify v0.13.0. backend/tests/test_api.py checks
   the version. backend/tests/test_clustering.py and tests/standalone.test.mjs
   check the scoring and topic behavior. docs/API.md, docs/ML_EXPLAINED.md
   and release/README.md explain response values, math and packaging.
3. `592c400` routes evaluation/chrome.cjs and evaluation/measure.py output to
   docs/evaluation/phase13. evaluation/graphs.py reads both phases. runs.csv
   contains trials, summary.csv contains aggregates, native.json times the
   Chrome workflow and memory.json records Python allocations. quality.png
   and performance.png compare results. Both evaluation READMEs link the
   [comparison](evaluation/phase13/README.md). release/build.py publishes
   the charts and release/site/index.html summarizes the measured results.
4. README.md highlights user-visible changes, ROADMAP.md tracks the milestone
   and this log records the work. Locally, 94 Python and 35 JavaScript tests
   passed, along with the Chrome workflow and package checks.

## Phase 14 · Release preparation

1. `7ec2c5b` separates access grants from repair in popup.js and adds
   spacing in popup.css. automatic.js rechecks navigation and access before
   bulk reload. tabService.js skips Incognito tabs. It joins content.js
   and metadataCache.js in masking links. extension.test.mjs covers both.
2. `1fae4af` adds recurring project matching to hints.py, clustering.py and
   the standalone engine.js. test_clustering.py and standalone.test.mjs
   exercise shared tools across projects. options/index.html and options.css
   explain the rule and fit shorter displays. config.py, manifest.json and
   test_api.py track version 0.14.0.
3. release/check-chrome.cjs covers a clean install, project grouping, Undo
   and optional live documentation pages. [Store materials](store/README.md)
   include three captures and a permission review. The first-run guide,
   API and ML docs, READMEs and roadmap describe the changes. The public
   site explains privacy and controls. 95 Python and 37 JavaScript tests passed.

## Phase 15 · Stable v1.0.0

1. `ded564a` updates extension/services/restore.js to recheck access and tab
   state after cache lookup. tests/extension.test.mjs covers interrupted
   repairs. release/check-permissions.cjs checks popup outcomes and a
   localhost login fixture. Native consent prompts require manual review.
2. `8f3e91c` aligns extension/manifest.json, backend/app/config.py and
   backend/tests/test_api.py. release/verify.py rejects unexpected grants
   and version drift. release/check-chrome.cjs verifies the installed
   version and makes screenshot theme selection explicit.
3. `6ca6193` adds tag publishing to .github/workflows/release.yml with
   release/notes/v1.0.0.md, a standalone ZIP and a SHA-256 checksum.
4. README.md and docs/API.md identify the stable release. release/README.md
   explains publication. docs/store/README.md includes reviewer instructions,
   privacy disclosures and assets. docs/ROADMAP.md separates store submission.
   Local checks passed with 95 Python tests, 38 JavaScript tests, a clean
   Chrome installation, public documentation pages and exact Undo.
