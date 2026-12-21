"""Generate the publication figures and summary from checked-in measurements."""
import csv
import json
from pathlib import Path
from statistics import mean, median

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import PercentFormatter, ScalarFormatter

from .corpus import SEEDS, SIZES

OUT = Path("docs/evaluation")
ENGINES = ["Chrome", "Python", "Host"]
COLORS = ["#087961", "#6348C3", "#BB5709", "#145789"]
INK = "#103C35"
plt.rcParams.update({"text.color": INK, "axes.labelcolor": INK, "font.size": 11,
                     "xtick.color": INK, "ytick.color": INK, "axes.spines.top": False,
                     "axes.spines.right": False, "axes.spines.left": False,
                     "axes.edgecolor": "#BDD2CC", "axes.titleweight": "bold"})


def summarize():
    with (OUT / "runs.csv").open(encoding="utf-8") as f:
        runs = list(csv.DictReader(f))
    summary = []
    for mode in ("mixed", "titles"):
        for n in SIZES:
            for engine in ENGINES:
                rows = [r for r in runs if r["mode"] == mode and int(r["size"]) == n and r["engine"] == engine]
                assert sorted(int(r["seed"]) for r in rows) == list(SEEDS)
                record = dict(mode=mode, size=n, engine=engine)
                for metric in ("accuracy", "ari", "nmi", "silhouette", "k"):
                    values = [float(r[metric]) for r in rows if r[metric]]
                    record[metric] = round(mean(values), 4) if values else ""
                if engine != "Host":
                    times = [float(r["ms"]) for r in rows]
                    record.update(ms=round(median(times), 2), low=round(min(times), 2), high=round(max(times), 2))
                summary.append(record)
    with (OUT / "summary.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=summary[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(summary)
    return summary


def frame(title, description, height):
    fig = plt.figure(figsize=(12, height), facecolor="white")
    fig.text(.055, 1 - .38 / height, "TABMIND     /     PHASE 12                                         SYNTHETIC BENCHMARK     •     v0.11.0",
             fontsize=10, weight="bold", color=COLORS[0])
    fig.text(.055, 1 - .86 / height, title, fontsize=21, weight="bold")
    fig.text(.055, 1 - 1.19 / height, description, fontsize=11, color="#45665F")
    return fig


def style(ax, title):
    ax.set_title(title, loc="left", pad=12, fontsize=13)
    ax.set_xticks(range(5), [str(n) for n in SIZES])
    ax.set_xlabel("Tabs")
    ax.tick_params(length=0, pad=6)
    ax.grid(axis="y", color="#DFEBE6")
    ax.set_axisbelow(True)


def quality(summary):
    fig = frame("How well did groups match the five tasks?",
                "Mean across five seeded batches per size. Higher scores indicate closer agreement with the labels.", 9)
    axes = fig.subplots(2, 2)
    fig.subplots_adjust(left=.085, right=.965, bottom=.135, top=.745, hspace=.63, wspace=.24)
    for ax, mode, metric, title in zip(axes.flat, ["titles", "mixed", "mixed", "mixed"],
            ["accuracy", "accuracy", "ari", "nmi"],
            ["Matched accuracy · titles only", "Matched accuracy · mixed metadata",
             "Adjusted Rand index · mixed metadata", "Normalized mutual information · mixed metadata"]):
        style(ax, title)
        for i, engine in enumerate(ENGINES):
            values = [r[metric] for r in summary if r["mode"] == mode and r["engine"] == engine]
            ax.bar(np.arange(5) + (i-1)*.24, values, width=.22, color=COLORS[i], label=engine)
        ax.set_ylim(-.1 if metric == "ari" else 0, 1)
        ax.set_yticks([0, .25, .5, .75, 1])
        if metric == "accuracy":
            ax.yaxis.set_major_formatter(PercentFormatter(1))
    fig.legend(axes[0, 0].containers, ["Chrome engine", "Python API", "Hostname baseline"],
               loc="upper left", bbox_to_anchor=(.05, .845), ncol=3, frameon=False)
    fig.text(.055, .032, "Mixed batches add descriptions and headings to about 70% of tabs. Scores measure membership, not label wording.", fontsize=10)
    fig.savefig(OUT / "quality.png", dpi=150)


def performance(summary):
    native = json.loads((OUT / "native.json").read_text())
    assert [r["size"] for r in native] == list(SIZES)
    fig = frame("Time to cluster, organize and undo",
                "Milliseconds on a logarithmic scale. Lower is faster. The two panels time different stages.", 6.4)
    axes = fig.subplots(1, 2)
    fig.subplots_adjust(left=.085, right=.965, bottom=.265, top=.68, wspace=.26)
    for ax, title in zip(axes, ["Mixed metadata · median per batch", "Discarded Chrome tabs · one run per size"]):
        style(ax, title)
        ax.set_yscale("log")
        ax.yaxis.set_major_formatter(ScalarFormatter())
        ax.minorticks_off()
        ax.set_xlim(-.18, 4.18)
    for i, engine in enumerate(ENGINES[:2]):
        rows = [r for r in summary if r["mode"] == "mixed" and r["engine"] == engine]
        axes[0].plot(range(5), [r["ms"] for r in rows], "o-", color=COLORS[i], label=engine, lw=2.5)
        axes[0].fill_between(range(5), [r["low"] for r in rows], [r["high"] for r in rows], color=COLORS[i], alpha=.13)
    for i, key in enumerate(["scan", "preview", "apply", "undo"]):
        axes[1].plot(range(5), [r[key] for r in native], marker="os^D"[i], lw=2.3,
                     label=key.title(), color=COLORS[i])
    for ax in axes:
        ax.legend(loc="upper center", bbox_to_anchor=(.5, -.22), ncol=4, frameon=False,
                  fontsize=10, columnspacing=1, handlelength=1.4)
    fig.text(.055, .046, "Left  ·  Shading spans five batch medians. Python includes local HTTP.      Right  ·  Chrome popup with title-only input.", fontsize=10)
    fig.savefig(OUT / "performance.png", dpi=150)


if __name__ == "__main__":
    data = summarize()
    quality(data)
    performance(data)
