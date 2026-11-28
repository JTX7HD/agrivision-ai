#!/usr/bin/env python3
"""
Static tomato class-index agreement test across production browser code,
the saved immutable benchmark metadata, and the validated training protocol.
No model inference; does not read or change benchmark image files.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def parse_browser_class_order(code: str):
    matches = re.findall(r"\{\s*index:\s*(\d+),\s*className:\s*'([^']+)'", code)
    if not matches:
        raise ValueError("No indexed tomato class mappings found in browser source")
    indices = [int(index) for index, _ in matches]
    if indices != list(range(len(indices))):
        raise ValueError(f"Browser class indices are not contiguous in order: {indices}")
    return [name for _, name in matches]


def validate_class_contract(browser_order, benchmark_order, protocol_order, class_breakdown):
    if not browser_order or len(browser_order) != 10:
        raise ValueError("Expected exactly ten tomato classes in browser source")
    if browser_order != benchmark_order:
        raise ValueError("Browser class names/order mismatch saved benchmark metadata")
    if browser_order != protocol_order:
        raise ValueError("Browser class names/order mismatch validated training protocol")
    if len(class_breakdown) != len(browser_order):
        raise ValueError("Protocol class breakdown cardinality mismatch")
    for expected_index, row in enumerate(class_breakdown):
        if row["class_index"] != expected_index or row["class_name"] != browser_order[expected_index]:
            raise ValueError(f"Protocol class breakdown mismatch at class {expected_index}")
    return True


def main():
    source = (ROOT / "src/services/onnx/classMapper.ts").read_text(encoding="utf-8")
    saved = json.loads((ROOT / "data/benchmark/results/benchmark_summary.json").read_text(encoding="utf-8"))
    protocol = json.loads((ROOT / "data/field_training_audit/revised_experiment_config.json").read_text(encoding="utf-8"))
    order = parse_browser_class_order(source)
    benchmark = saved["meta"]["classes"]
    if [row["index"] for row in benchmark] != list(range(len(benchmark))):
        raise ValueError("Benchmark class index sequence is invalid")
    validate_class_contract(
        order,
        [row["className"] for row in benchmark],
        protocol["model_compatibility"]["class_order"],
        protocol["class_breakdown"],
    )
    print(f"PASS: {len(order)} tomato class indices align across browser, benchmark, and training protocol")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, ValueError, json.JSONDecodeError) as exc:
        print(f"FAIL: tomato class contract: {exc}", file=sys.stderr)
        sys.exit(1)
