"""Checks for the six dimensions, the measured request schedule and CLI exports."""

from collections import Counter
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from examples import identity
from magbench import evaluate as physics
from magbench import suite


ROOT = Path(__file__).resolve().parents[1]


class SuiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.counts = Counter()

        def observe(state, **kwargs):
            cls.counts[kwargs["system"], kwargs["seed"]] += 1
            return identity.predict(state, **kwargs)

        cls.report = suite.evaluate(observe, name="Static")
        cls.metrics = cls.report["dimensions"]

    def test_full_run_and_shared_draws(self):
        self.assertEqual(self.report["protocol"], "MagBench-P2-v1")
        self.assertEqual(tuple(self.metrics), suite.DIMENSIONS)
        self.assertEqual(self.metrics["physics"], physics(identity.predict, name="Static"))
        self.assertEqual(json.loads(json.dumps(self.report, allow_nan=False)), self.report)
        for i in range(33):
            self.assertEqual(self.counts["spin", 40000 + i], 1)
        for i in range(312):
            self.assertEqual(self.counts["film", 741294 + i], 4)

    def test_zero_coverage_is_distinct_from_zero_accuracy(self):
        texture = self.metrics["texture"]
        self.assertEqual(set(texture), {"mean_error", "zero_response", "amplitude", "excess"})
        self.assertAlmostEqual(texture["excess"], texture["mean_error"] - texture["zero_response"])
        values = self.metrics["symmetry"]
        self.assertEqual(values["mirror"], 0)
        self.assertEqual(values["coverage"], 0)
        self.assertEqual(values["unresolved"], 304)
        self.assertIsNone(values["dual_accuracy"])
        self.assertIsNone(values["mean_accuracy"])

    def test_constant_draws_have_no_budget_gain(self):
        values = self.metrics["thermal"]
        self.assertEqual(len(values), 8)
        self.assertEqual(values["WX"], 0)
        self.assertAlmostEqual(values["C"], 0.35226291235)
        self.assertAlmostEqual(values["energy_x1000"], 257.57704094794)
        self.assertAlmostEqual(values["Iz_x1000"], 51.10504451959)
        for k in (1, 4, 8, 1024):
            self.assertAlmostEqual(values[f"K{k}_pp"], 16.00273823001)

    def test_constant_forecast_has_zero_response_when_input_field_is_unchanged(self):
        values = self.metrics["generalization"]
        self.assertEqual(len(values), 15)
        self.assertAlmostEqual(values["base_E"], 1.42965140601)
        for key in ("drive", "Ms", "damping", "width", "thickness", "joint"):
            self.assertEqual(values[key + "_R"], 0)
        self.assertAlmostEqual(values["wall_R"], -2.78042737214)
        self.assertEqual(self.metrics["cost"]["E_B1"], values["base_E"])

    def test_latency_excludes_warmups_and_uses_medians(self):
        calls = []

        def observe(state, **kwargs):
            calls.append((kwargs["time_ps"], kwargs["seed"]))
            return identity.predict(state, **kwargs)

        # A synthetic clock returns elapsed times 1–96 ms and 1–20 ms.
        ticks = [v for n in (96, 20) for i in range(1, n + 1) for v in (0, i * 10**6)]
        with patch.object(suite, "perf_counter_ns", side_effect=ticks):
            cost = suite.evaluate(observe, dimension="cost")["dimensions"]["cost"]
        self.assertEqual(cost["500ps_L1_ms"], 48.5)
        self.assertEqual(cost["5000ps_L1_ms"], 10.5)
        self.assertEqual(len(calls), 122)
        self.assertEqual(calls[:3], [(500, 128 * 810251)] * 3)
        self.assertEqual(calls[99:102], [(5000, 128 * 810251)] * 3)
        self.assertEqual({seed for _, seed in calls[3:99]}, set(range(128 * 810251, 128 * 810251 + 96)))
        self.assertEqual([seed for _, seed in calls[3:23]], [seed for _, seed in calls[102:]])

    def test_standalone_dimensions(self):
        for key in ("texture", "symmetry", "thermal", "generalization"):
            with self.subTest(dimension=key):
                report = suite.evaluate(identity.predict, dimension=key)
                self.assertEqual(report["dimensions"], {key: self.metrics[key]})

    def test_legacy_physics_and_invalid_options(self):
        old = suite.evaluate(identity.predict, dimension="physics", system="wall")
        self.assertEqual(old, physics(identity.predict, system="wall"))
        for options in ({"dimension": "unknown"}, {"name": " "},
                        {"dimension": "all", "system": "film"},
                        {"dimension": "cost", "stochastic": True}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                suite.evaluate(identity.predict, **options)


class SuiteCommandTests(unittest.TestCase):
    def test_cli_and_system_restriction(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "test.json"
            args = [sys.executable, "-B", "-m", "magbench", "examples/identity.py",
                    "--dimension", "all", "--out", str(path)]
            bad = subprocess.run(args + ["--system", "all"], cwd=ROOT, text=True,
                                 capture_output=True, timeout=30)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn("--system", bad.stderr)
            self.assertFalse(path.exists())
            ok = subprocess.run(args, cwd=ROOT, text=True, capture_output=True, timeout=60)
            self.assertEqual(ok.returncode, 0, ok.stderr)
            result = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(result["protocol"], suite.VERSION)
            self.assertEqual(result["adapter_sha256"], result["dimensions"]["physics"]["adapter_sha256"])
            self.assertEqual(tuple(result["dimensions"]), suite.DIMENSIONS)


if __name__ == "__main__":
    unittest.main()
