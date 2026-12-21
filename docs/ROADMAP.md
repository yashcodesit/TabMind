# TabMind roadmap

Each phase ends with a working check and a [development log entry](DEVELOPMENT_LOG.md).
Only checked phases are complete.

- [x] **0 · Setup** — Prepare Git, GitHub, the Python environment and documentation.
- [x] **1 · Chrome foundation** — Load a Manifest V3 popup and service worker without errors.
- [x] **2 · Dashboard** — Preview sample groups, try organizing and undoing, switch themes and test empty, loading and worker error states.
- [x] **3 · Tab collection** — Read eligible titles and permitted metadata. Test pinned and restricted tabs.
- [x] **3.5 · Session cache** — Reuse sanitized metadata while tabs are frozen and invalidate stale entries.
- [x] **4 · Local API** — Serve health checks, validate batches at `POST /cluster` and provide [local Swagger docs](API.md).
- [x] **5 · Text cleanup** — [Normalize titles, descriptions and headings](ML_EXPLAINED.md) and preview the resulting text.
- [x] **6 · TF-IDF** — Score words and phrases, preserve empty rows and preview cosine similarity.
- [x] **7 · K-Means** — Compare silhouette scores and return groups, including fallbacks for small and duplicate collections.
- [x] **8 · Naming** — [Label clusters](ML_EXPLAINED.md#phase-8) with shared terms, preserve project names and resolve duplicates.
- [x] **9 · Integration** — [Preview suggestions in Chrome](../extension/README.md#preview-real-tabs) and handle a stopped backend.
- [x] **10 · Grouping** — [Apply native groups and undo](../extension/README.md#organize-and-undo). Protect pinned and already grouped tabs.
- [x] **11 · Preferences** — [Set up opt-in automation](../extension/README.md#grouping-preferences), exclusions, group sizes, colors and project names.
- [x] **11.5 · CI/CD** — [Test, build, publish and verify](../release/README.md#automatic-deployment) the public website and extension ZIP from main.
- [x] **12 · Evaluation** — [Measure quality, latency and memory](evaluation/README.md) on synthetic tab collections from 10 to 500.
- [x] **13 · Grouping and Undo** — [Compare activity hints, K selection and faster Undo](evaluation/phase13/README.md).
- [x] **14 · Release preparation** — [Clean-install tests, user guide, privacy review and store assets](store/README.md).
- [x] **15 · Stable v1.0.0** — [Verified ZIP and release notes](../release/notes/v1.0.0.md), automated permission checks and store materials.
- [ ] **Store submission** — Review native Chrome permission dialogs, publisher details and declarations before submitting.

Phase 10 completes the first end-to-end workflow. Users can preview,
apply and undo groups in Chrome with a local backend.
