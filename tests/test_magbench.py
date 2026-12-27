"""Offline tests for the public Python interface, scoring and command line."""

from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np

from examples import identity, rigid_wall
from magbench import evaluate, film
from magbench.core import checked, result, summarize


ROOT = Path(__file__).resolve().parents[1]
COUNTS = [48, 48, 48, 6, 1, 6, 24, 30, 24]


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.m0 = np.zeros((3, 2, 4))
        self.m0[0] = 1

    def deliver(self, value, samples=1):
        return checked(lambda state, **kwargs: value)("film", self.m0, {}, 5, 17, samples)

    def test_single_and_batched_directions(self):
        np.testing.assert_equal(self.deliver(5 * self.m0), self.m0)
        np.testing.assert_equal(self.deliver(self.m0[None]), self.m0)
        batch = np.stack((2 * self.m0, -3 * self.m0))
        np.testing.assert_equal(self.deliver(batch, 2), np.stack((self.m0, -self.m0)))

    def test_wrong_shape_count_or_dtype(self):
        for value, n in ((self.m0.T, 1), (self.m0, 2), (self.m0[None], 3),
                         (self.m0.astype(complex), 1), (self.m0.astype(str), 1)):
            with self.subTest(shape=value.shape, dtype=value.dtype, n=n):
                with self.assertRaisesRegex(ValueError, "film.*seed=17.*expected"):
                    self.deliver(value, n)

    def test_one_invalid_cell_rejects_the_whole_ensemble(self):
        for x in (0.0, 1e-16, np.nan, np.inf, -np.inf):
            with self.subTest(x=x):
                batch = np.stack((self.m0, self.m0))
                batch[1, 0, 1, 2] = x
                with self.assertRaisesRegex(ValueError, "finite.*nonzero"):
                    self.deliver(batch, 2)

    def test_mutating_an_adapter_input_does_not_affect_the_next_call(self):
        def mutate(state, *, params, **kwargs):
            state[0] *= -1
            params.clear()
            return state

        original = self.m0.copy()
        params = {"alpha": 0.2, "B_T": (0.1, 0.0, 0.0)}
        call = checked(mutate)
        for seed in (0, 1):
            np.testing.assert_equal(call("film", self.m0, params, 250, seed), -original)
        np.testing.assert_equal(self.m0, original)
        self.assertEqual(params, {"alpha": 0.2, "B_T": (0.1, 0.0, 0.0)})

    def test_invalid_model_or_system(self):
        with self.assertRaises(TypeError):
            evaluate(None)
        for options in ({"name": "  "}, {"name": "x" * 65}, {"system": "unknown"}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                evaluate(identity.predict, **options)


class ScoringTests(unittest.TestCase):
    def test_worst_component_and_inclusive_tolerance(self):
        row = result(1, "case", {"a": 0.01, "b": 0.2}, {"a": 0.1, "b": 0.2})
        self.assertTrue(row["passed"])
        self.assertEqual(row["score"], 50)
        row = result(1, "case", {"a": 0.3}, {"a": 0.1})
        self.assertFalse(row["passed"])
        self.assertAlmostEqual(row["score"], 25)
        failed = result(8, "case", {}, {}, "missing centre")
        self.assertFalse(failed["passed"])
        self.assertEqual(failed["score"], 0)

    def test_bad_measurements_do_not_become_scores(self):
        for errors, limits in (({}, {}), ({"a": 1}, {"b": 1}), ({"a": -1}, {"a": 1}),
                               ({"a": np.nan}, {"a": 1}), ({"a": 0}, {"a": np.inf}),
                               ({"a": 1}, {"a": 0})):
            with self.subTest(errors=errors, limits=limits), self.assertRaises(ValueError):
                result(1, "case", errors, limits)

    def test_stochastic_restart_scores_individual_draws_before_averaging(self):
        # A single site keeps this fast while exercising the full sampling budget.
        x, y, z = np.eye(3).reshape(3, 3, 1, 1)
        requests = {}

        def predict(state, t, seed):
            self.assertNotIn(seed, requests)
            requests[seed] = t
            draw, branch = divmod(seed, 3)
            if branch == 0:
                self.assertTrue(np.array_equal(state, x))
                self.assertEqual(t, 500)
                return -x if draw % 2 else x
            self.assertEqual(t, 250)
            if branch == 1:
                self.assertTrue(np.array_equal(state, x))
                return z
            self.assertTrue(np.array_equal(state, z))
            return -x

        row = film._restart("toy", predict, x, [x, x, y, x], (1, 1, 2), True)
        # Direct q alternates between 0 and 2. Its mean equals the target,
        # while the RMS error is 1. Draw zero is supplied by the first query.
        self.assertEqual(set(requests), set(range(1, 3 * 1024)))
        self.assertEqual(Counter(requests.values()), {250: 2048, 500: 1023})
        self.assertEqual(row["errors"], {"mid": 0, "direct": 1, "restarted": 0, "closure": 0})
        self.assertAlmostEqual(row["score"], 100 / 11)


class EvaluationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = evaluate(identity.predict, name="  Static  ")

    def test_identity_control_and_json_round_trip(self):
        report = self.report
        self.assertEqual(report["protocol"], "MB9-v1")
        self.assertEqual(report["model"], "Static")
        self.assertEqual(report["systems"], ["film", "spin", "wall"])
        self.assertEqual(len(report["cases"]), 235)
        self.assertEqual([row["count"] for row in report["results"]], COUNTS)
        self.assertEqual([row["passed"] for row in report["results"]], [0] * 9)
        self.assertTrue(all(not row["passed"] for row in report["cases"]))
        for row in report["results"][:3]:
            self.assertAlmostEqual(row["score"], 100 / 11)
        self.assertEqual(json.loads(json.dumps(report, allow_nan=False)), report)

    def test_individual_systems_match_the_full_run(self):
        for name, n in (("film", 144), ("spin", 13), ("wall", 78)):
            with self.subTest(system=name):
                report = evaluate(identity.predict, system=name)
                self.assertEqual(report["systems"], [name])
                self.assertEqual(len(report["cases"]), n)
                expected = [r for r in self.report["results"] if r["system"] == name]
                self.assertEqual(report["results"], expected)

    def test_no_missing_or_duplicate_conditions(self):
        rows = self.report["cases"]
        for bad in (rows[1:], [rows[3], *rows[1:]]):
            with self.assertRaisesRegex(ValueError, "Incomplete or duplicate"):
                summarize(bad, ["film"])

    def test_wall_control_has_resolvable_width_and_motion(self):
        report = evaluate(rigid_wall.predict, system="wall")
        self.assertEqual([r["passed"] for r in report["results"]], [16, 30, 24])

    def test_unresolved_wall_stays_in_denominator(self):
        def uniform(state, **kwargs):
            state[:] = 0
            state[2] = 1
            return state

        rows = evaluate(uniform, system="wall")["cases"]
        unresolved = [r for r in rows if r["gate"] in (8, 9)]
        self.assertEqual(len(unresolved), 54)
        self.assertTrue(all(r["failure"] and r["score"] == 0 for r in unresolved))


class CommandLineTests(unittest.TestCase):
    def cli(self, *args):
        return subprocess.run(
            [sys.executable, "-B", "-m", "magbench", *args], cwd=ROOT,
            capture_output=True, text=True, timeout=30,
        )

    def test_export_and_overwrite_protection(self):
        adapter = ROOT / "examples" / "identity.py"
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / "nested" / "report.json"
            args = (adapter, "--system", "spin", "--name", "Static", "--out", out)
            command = self.cli(*args)
            self.assertEqual(command.returncode, 0, command.stderr)
            report = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(report.pop("adapter_sha256"), hashlib.sha256(adapter.read_bytes()).hexdigest())
            self.assertEqual(report, evaluate(identity.predict, system="spin", name="Static"))
            out.write_text("preserve", encoding="utf-8")
            self.assertNotEqual(self.cli(*args).returncode, 0)
            self.assertEqual(out.read_text(encoding="utf-8"), "preserve")
            command = self.cli(*args, "--force")
            self.assertEqual(command.returncode, 0, command.stderr)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8"))["model"], "Static")

    def test_missing_function_does_not_create_a_result(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "empty.py"
            path.write_text("", encoding="utf-8")
            out = path.with_suffix(".json")
            command = self.cli(path, "--out", out)
            self.assertNotEqual(command.returncode, 0)
            self.assertIn("predict", command.stderr)
            self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
