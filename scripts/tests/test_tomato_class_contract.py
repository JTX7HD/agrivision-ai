import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from check_tomato_class_contract import (
    parse_browser_class_order,
    validate_class_contract,
)


class TomatoClassContractTests(unittest.TestCase):
    def setUp(self):
        self.names = [f"Tomato__class_{i}" for i in range(10)]
        self.rows = [
            {"class_index": i, "class_name": name}
            for i, name in enumerate(self.names)
        ]

    def test_valid_indexed_mapping(self):
        source = "\n".join(
            f"{{ index: {i}, className: '{name}', displayName: '{name}' }},"
            for i, name in enumerate(self.names)
        )
        self.assertEqual(parse_browser_class_order(source), self.names)
        self.assertTrue(validate_class_contract(
            self.names, self.names, self.names, self.rows
        ))

    def test_rejects_inverted_browser_indices(self):
        source = "{ index: 1, className: 'A' }, { index: 0, className: 'B' }"
        with self.assertRaisesRegex(ValueError, "contiguous"):
            parse_browser_class_order(source)

    def test_rejects_reordered_benchmark_labels(self):
        corrupt = self.names.copy()
        corrupt[0], corrupt[1] = corrupt[1], corrupt[0]
        with self.assertRaisesRegex(ValueError, "benchmark"):
            validate_class_contract(self.names, corrupt, self.names, self.rows)

    def test_rejects_reordered_training_labels(self):
        corrupt = self.names.copy()
        corrupt[0], corrupt[1] = corrupt[1], corrupt[0]
        with self.assertRaisesRegex(ValueError, "training protocol"):
            validate_class_contract(self.names, self.names, corrupt, self.rows)

    def test_rejects_mismatched_breakdown(self):
        bad_rows = [dict(row) for row in self.rows]
        bad_rows[2]["class_index"] = 3
        with self.assertRaisesRegex(ValueError, "breakdown"):
            validate_class_contract(self.names, self.names, self.names, bad_rows)


if __name__ == "__main__":
    unittest.main()
