# Phase 13 · TabMind v0.13.0

At 500 tabs, Chrome matched 80.0% of the intended tasks from titles alone,
up 48 percentage points. Undo finished 8.56 seconds sooner. These results
apply to a controlled synthetic workload. The activity dictionary was
designed with knowledge of the benchmark and covers all five tasks.
This is a regression comparison, not a prediction for unfamiliar browsing.

## Grouping

Each cell compares Phase 12 → Phase 13. Accuracy measures membership after
matching each proposed group to at most one intended task. Splitting a
task can cost points even if both resulting groups are useful.

| Tabs | Chrome titles | Python titles | Chrome mixed | Python mixed |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 64 → 86% | 62 → 88% | 72 → 100% | 70 → 100% |
| 50 | 39.6 → 80% | 39.2 → 79.2% | 54.8 → 95.2% | 56.4 → 95.2% |
| 100 | 30 → 77% | 33.4 → 77% | 53.8 → 96.4% | 52.8 → 93.8% |
| 200 | 31.3 → 78.9% | 34.5 → 78.9% | 60 → 93.8% | 60.4 → 93.5% |
| 500 | 32 → 80% | 34.2 → 80% | 61.1 → 94% | 62.2 → 93.4% |

![Matched accuracy and average K for both engines](quality.png)

The orange dotted line marks five intended tasks. At 500 tabs, mean K
fell from 10 to 8.2 for Chrome titles and 8.6 for Python titles. Mixed
inputs gave 5.8 and 6.0 respectively. Unknown and generic titles still
split into extra groups. At 10 tabs Chrome's title-only mean stayed at 6.2.
The [new rules](../../ML_EXPLAINED.md#phase-13--connect-short-titles)
add supported activity clues and discount extra clusters. The comparison
measures both changes together. No task labels, domains or preset K enter
the engines. At 500 mixed tabs the Chrome adjusted Rand index rose from
0.534 to 0.897 while silhouette in plain TF-IDF space fell from 0.087
to 0.068. The activity clues connect pages with little literal overlap.

## Chrome performance

| Tabs | Apply, ms | Undo, ms | Change in Undo time |
| ---: | ---: | ---: | ---: |
| 10 | 157 → 221 | 109 → 123 | 14 ms slower |
| 50 | 572 → 376 | 675 → 325 | 350 ms faster |
| 100 | 854 → 658 | 1,440 → 590 | 850 ms faster |
| 200 | 1,501 → 1,397 | 4,102 → 1,784 | 2,318 ms faster |
| 500 | 10,098 → 7,131 | 19,041 → 10,485 | 8,556 ms faster |

![Engine timing and Chrome operations](performance.png)

Chrome kept all tabs discarded and restored their original order at every
size. Each phase ran the native workflow once per size on the same PC.
At 500 tabs the new run created seven groups versus ten previously.
Group count, tab layout and machine load can all affect the timings.
These runs do not isolate the contribution of batching or measure live
page extraction. The left chart shows only Phase 13 engine timings.

## Reproduce and inspect

Follow the [Windows steps](../README.md#reproduce-on-windows) on this
revision. Use commit `3868396` in a separate checkout for the baseline.
The unchanged generator pairs the same titles across two modes with five
seeds at each size. Mixed mode adds headings and descriptions with 70%
probability. See the [original methodology](../README.md#test-design-and-limitations).
Tests also cover travel and cooking, ambiguous clues, unrelated custom
projects, close K scores and existing groups between restored tabs.

- [Per-case scores and timings](runs.csv) and [five-seed averages](summary.csv)
- [Native Chrome measurements](native.json) and [Python allocation peaks](memory.json)
- [Baseline averages](../summary.csv) and [baseline Chrome measurements](../native.json)
