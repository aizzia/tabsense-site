"""Reproduce the four synthetic examples with core-btr==0.2.0.

Run with Python 3.12 and torch==2.15.0. Redirect stdout to replay-v0.2.0.json to compare
with the published file. This is separate from the top-10 banking suite.
"""
import json
from importlib.metadata import version

import numpy as np
import pandas as pd
from core_btr import demo_suite as demo


def record():
    if version("core-btr") != "0.2.0":
        raise RuntimeError("Expected core-btr==0.2.0")
    pod = demo.load_demo_bundle()
    _, index, _ = demo._split_banking_dataset(demo.make_banking_rail_dataset())
    ids, vectors = demo._pooled_views(pod.builder, index)
    assert list(ids) == list(pod.db_ids)
    label = index.groupby("window_id")["regime"].last().to_dict()
    k = 5
    report = {"release": "0.2.0", "synthetic_seed": 2026, "split_seed": 42,
              "index_size": len(ids), "top_k": k, "bundle_sha256": pod.bundle_sha256,
              "cases": {}}
    for case in demo.spotlight_cases():
        events = case["events"]
        frame = pd.DataFrame(events).assign(window_id=case["id"])
        _, query = demo._pooled_views(pod.builder, frame)
        order = np.argsort(-(vectors @ query[0]), kind="stable")[:k]
        pooled = [{"entity_id": ids[j], "cohort": label[ids[j]]} for j in order]
        result = pod.query_live_events(events, top_k=k)
        report["cases"][case["id"]] = {
            "events": events, "pooled_knn": pooled, "core_btr": result,
            "returned_cohorts": [label[m["entity_id"]] for m in result["matches"]],
        }
    return report


if __name__ == "__main__":
    with demo.zero_egress_guard():
        print(json.dumps(record(), indent=2, allow_nan=False))
