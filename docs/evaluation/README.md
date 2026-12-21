# TabMind v0.11.0 evaluation

This report preserves the Phase 12 baseline at commit `3868396`.
See [Phase 13](phase13/README.md) for current results. Running the commands
below on current main writes the new measurements under `phase13/`.

**Metadata helped on these synthetic tasks.** At 500 tabs, matched accuracy
rose from 32.0% to 61.1% in the standalone extension and from 34.2% to
62.2% in Python. The hostname baseline scored 45.8%. With titles alone
both engines fell below that baseline at every tested size on average.

**The largest wait was Undo.** The 500-tab Chrome run took 10.10 seconds
to apply ten native groups and 19.04 seconds to undo them. All five runs
restored the exact tab sequence. For a large window, review suggestions
before organizing and allow time for Chrome to finish.

These are measurements of one version on one PC. No personal pages were
used. The public extension uses the Chrome engine. The Python API is a
separate developer version.

## Grouping accuracy

| Tabs | Titles · Chrome | Titles · Python | Mixed · Chrome | Mixed · Python | Hostname |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 64.0% | 62.0% | 72.0% | 70.0% | 66.0% |
| 50 | 39.6% | 39.2% | 54.8% | 56.4% | 47.6% |
| 100 | 30.0% | 33.4% | 53.8% | 52.8% | 47.4% |
| 200 | 31.3% | 34.5% | 60.0% | 60.4% | 46.3% |
| 500 | 32.0% | 34.2% | 61.1% | 62.2% | 45.8% |

![Matched accuracy by input type, adjusted Rand index and normalized mutual information](quality.png)

**What counts as correct?** Each tab belongs to one of five intended tasks.
Cluster IDs are arbitrary. We form a table counting overlaps and use an
optimal one-to-one assignment to maximize correct matches. Divide the
number of matched tabs by all tabs. If one task splits into two pure groups
of six and four, only six can count toward that task. This metric penalizes
both merging and splitting. It does not evaluate the generated names.

The standalone engine chose the maximum of ten clusters for every batch
of 50 or more tabs. The five task labels are broader than some subtopics,
so a useful split can still lose points. At 500 tabs with mixed metadata,
both engines chose ten groups for all five seeds.

| Mixed inputs, 500 tabs | ARI | NMI | Common-space silhouette |
| --- | ---: | ---: | ---: |
| Chrome | 0.534 | 0.678 | 0.087 |
| Python | 0.612 | 0.755 | 0.088 |
| Hostname | 0.249 | 0.397 | −0.009 |

- **Adjusted Rand index (ARI)** measures whether pairs of tabs are grouped
  consistently with the task labels, adjusting for chance. One is perfect,
  zero is near chance, and negative scores are possible.
- **Normalized mutual information (NMI)** measures shared information
  between the two partitions from zero to one. It can favor many clusters
  in small samples. Read it alongside ARI and the number of groups.
- **Silhouette** measures separation without consulting the labels. All
  partitions are rescored using Euclidean distances in the same Python
  TF-IDF space. This differs from Chrome's internal feature space. Scores
  near zero indicate weak separation. A higher silhouette need not mean
  higher task accuracy.

## Performance

| Tabs | Chrome engine, mixed | Python HTTP, mixed | Python traced peak | Popup scan | Preview | Apply | Undo |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 2.0 ms | 374 ms | 0.20 MiB | 253 ms | 115 ms | 157 ms | 109 ms |
| 50 | 12.6 ms | 467 ms | 0.35 MiB | 265 ms | 79 ms | 572 ms | 675 ms |
| 100 | 46.0 ms | 533 ms | 0.55 MiB | 389 ms | 107 ms | 854 ms | 1,440 ms |
| 200 | 172.3 ms | 641 ms | 1.08 MiB | 450 ms | 122 ms | 1,501 ms | 4,102 ms |
| 500 | 1,393.7 ms | 930 ms | 4.76 MiB | 1,996 ms | 1,420 ms | 10,098 ms | 19,041 ms |

![Engine and local API timings alongside the Chrome workflow](performance.png)

The first two columns measure separate alternatives. Chrome times the
packaged JavaScript function in the extension context. Python measures a
warm HTTP round trip through Uvicorn on loopback, including JSON, validation
and the model. Each batch gets one warm-up and three timed calls. The table
reports the median of five per-seed medians. At 500 tabs the mixed Chrome
medians ranged from 1.18 to 1.71 seconds. Python ranged from 0.89 to 1.01.
Do not add these timings to the separate popup measurements.

Memory uses a separate mixed request per size with seed 17 after warm-up.
Python tracemalloc measures peak traced allocations in the shared client and
server process. It excludes preexisting allocations and may omit native
memory. It does not represent total RAM or Chrome memory.

The last four columns are a single end-to-end run at each size. We opened
loopback HTTP pages five at a time in a disposable headless Chrome profile,
then discarded each page while retaining its title. Each size uses a prefix
of the shuffled 500-title seed 17 case. The popup was opened as an extension
page. We timed opening through button readiness, clicking Preview through
Organize availability, applying through success, and Undo through confirmation.
These include browser automation overhead. We verified every tab stayed
discarded and entered a group, then checked IDs, titles, discard state,
membership and order after Undo. No live-page extraction or page creation
time is included. Loading 500 active websites would be a different workload.

## Test design and limitations

- The [generator](../../evaluation/corpus.py) creates equal numbers of
  development, job search, college, shopping and entertainment tasks. Five
  seeds per size generate paired inputs. Titles are identical across each
  pair. Mixed cases add a related description and heading with 70% probability.
  Generic titles occur with 8% probability. Repeated templates and headings
  can make a topic easier to recognize than real browsing would.
- Each tab has a 45% chance of a task-specific host. Otherwise it uses
  one of four shared hosts. The baseline groups by exact host. Hosts and
  task labels are withheld from both engines. Changing the domain mix
  can change the ranking. Scores are averages across seeds, not estimates
  of real-user accuracy. Smaller samples overlap with larger samples.
- Default automatic K selection is capped at ten. The benchmark requires
  one assignment per nonempty input. Results cover manual preview and
  grouping. Background thresholds, auto-group filters and naming quality
  are outside these measurements.
- Windows 11 Home, Intel Core i5-13500H, approximately 16 GB RAM, Chrome
  159.0.8154.110, Node 24.16.0, Puppeteer Core 24.43.1, Python 3.12.13,
  scikit-learn 1.10.0 and NumPy 2.5.5. Python numerical threads limited to one.
  Timings depend on device load, environment and versions.

**Next experiments.** Compare lower group caps on held-out tasks, test
short titles with less repeated vocabulary and profile the individual
Chrome moves during Undo before changing the grouping algorithm.

## Reproduce on Windows

Start in the repository root after the [developer setup](../../README.md#developer-quick-start).
Use a fresh terminal. The benchmark creates a separate Chrome profile.
It can run for several minutes and needs resources for up to 500 discarded tabs.
Close other heavy applications first. Set `CHROME` for a different executable path.

```powershell
$python = ".\.venv\Scripts\python.exe"
& $python release/build.py
& $python -m evaluation.corpus
npm install --prefix dist/browser-tools puppeteer-core@24.43.1 --no-audit --no-fund
$env:NODE_PATH = (Resolve-Path dist/browser-tools/node_modules).Path
$env:PACK = Join-Path $env:TEMP ("tabmind-evaluation-" + [guid]::NewGuid())
Expand-Archive dist/public/TabMind.zip -DestinationPath $env:PACK
node evaluation/chrome.cjs
$env:OMP_NUM_THREADS = "1"
$env:OPENBLAS_NUM_THREADS = "1"
& $python -m evaluation.measure
```

To redraw the graphs from the checked-in measurements, run just this block.
Chart dependencies stay outside the app environment.

```powershell
uv pip install --target dist/chart-libs matplotlib==3.11.2 --python .venv\Scripts\python.exe
$env:PYTHONPATH = (Resolve-Path dist/chart-libs).Path
.\.venv\Scripts\python.exe -m evaluation.graphs
Remove-Item Env:PYTHONPATH
```

Inspect [individual trials](runs.csv), [aggregate scores](summary.csv),
[traced allocations](memory.json) and [browser timings](native.json).
Measurements and plots are snapshots. CI runs scoring tests and publishes
the checked-in charts without launching the 500-tab benchmark on every push.
