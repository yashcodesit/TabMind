"""Compare Chrome's standalone engine, the loopback API and hostname grouping."""
import csv
import json
import socket
import threading
import time
import tracemalloc
from contextlib import contextmanager
from pathlib import Path
from statistics import median

import httpx
import uvicorn
from scipy.optimize import linear_sum_assignment
from sklearn.metrics import adjusted_rand_score, normalized_mutual_info_score, silhouette_score
from sklearn.metrics.cluster import contingency_matrix
from threadpoolctl import threadpool_limits

from backend.app.main import app
from backend.app.security import PAIRING_CODE
from backend.app.ml.preprocessing import preprocess_tabs
from backend.app.ml.vectorizer import vectorize
from backend.app.schemas import Tab
from .corpus import SEEDS, SIZES, sample

OUT = Path("docs/evaluation/phase13")


@contextmanager
def api():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, log_level="error", access_log=False))
        worker = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        worker.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(.05)
            else:
                raise RuntimeError("Benchmark server did not start")
            with httpx.Client(base_url=f"http://127.0.0.1:{sock.getsockname()[1]}",
                              headers={"X-TabMind-Key": PAIRING_CODE}, timeout=60, trust_env=False) as client:
                yield client
        finally:
            server.should_exit = True
            worker.join(timeout=10)


def predict(result, ids):
    pairs = [(i, label) for label, group in enumerate(result["groups"]) for i in group["tab_ids"]]
    if result["ungrouped_tab_ids"] or sorted(i for i, _ in pairs) != sorted(ids):
        raise ValueError("Every nonempty synthetic tab must occur exactly once")
    mapping = dict(pairs)
    return [mapping[i] for i in ids]


def metrics(truth, labels, matrix):
    # One predicted cluster can claim at most one task, even if K differs from five.
    table = contingency_matrix(truth, labels)
    assignment = linear_sum_assignment(table, maximize=True)
    k = len(set(labels))
    return dict(k=k, accuracy=table[assignment].sum() / len(labels),
                ari=adjusted_rand_score(truth, labels),
                nmi=normalized_mutual_info_score(truth, labels),
                silhouette=silhouette_score(matrix, labels) if 1 < k < len(labels) else None)


def main():
    runs = json.loads(Path("dist/chrome-engine.json").read_text())
    browser = {(r["size"], r["seed"], r["mixed"]): r for r in runs}
    records, memory = [], []
    with threadpool_limits(limits=1), api() as client:
        for size in SIZES:
            for seed in SEEDS:
                for mixed in (False, True):
                    tabs, truth, hosts = zip(*sample(size, seed, mixed))
                    ids = [t["id"] for t in tabs]
                    matrix = vectorize(preprocess_tabs([Tab(**t) for t in tabs])).matrix
                    js = browser[size, seed, mixed]
                    times = []
                    for trial in range(4):
                        start = time.perf_counter()
                        result = client.post("/cluster", json={"tabs": tabs}).raise_for_status().json()
                        if trial:
                            times.append(1000 * (time.perf_counter() - start))
                    for engine, labels, timing in [
                        ("Chrome", predict(js["output"], ids), js["times"]),
                        ("Python", predict(result, ids), times),
                        ("Host", hosts, []),
                    ]:
                        record = dict(size=size, seed=seed, mode="mixed" if mixed else "titles",
                                      metadata=sum("description" in t for t in tabs), engine=engine,
                                      **metrics(truth, labels, matrix), ms=median(timing) if timing else None)
                        record.update({f"trial{i+1}": v for i, v in enumerate(timing)})
                        records.append(record)
            print("API and quality checks finished", size, flush=True)
        # Measure allocation separately so tracing cannot slow down timed trials.
        for size in SIZES:
            tabs = [t for t, _, _ in sample(size, SEEDS[0], True)]
            tracemalloc.start()
            client.post("/cluster", json={"tabs": tabs}).raise_for_status()
            _, peak = tracemalloc.get_traced_memory()
            tracemalloc.stop()
            memory.append(dict(size=size, traced_peak_bytes=peak))
    OUT.mkdir(exist_ok=True)
    (OUT / "memory.json").write_text(json.dumps(memory, indent=2) + "\n", encoding="utf-8")
    with (OUT / "runs.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=records[0].keys(), lineterminator="\n")
        writer.writeheader()
        for row in records:
            writer.writerow({k: round(v, 6) if isinstance(v, float) else v for k, v in row.items()})


if __name__ == "__main__":
    main()
