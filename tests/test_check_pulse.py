"""Check terminal field scoring for a single 0 K pulse on a shared grid."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from magbench import pulse_accuracy as check_pulse
from tools import check_pulse as cli


class PulseFieldTests(unittest.TestCase):
    def setUp(self):
        # A uniform +x reference gives analytical errors for the sign tests.
        self.target = np.zeros((3, 32, 128), dtype=np.float64)
        self.target[0] = 1.
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        ref = Path(folder.name) / "pulse.npz"
        np.savez(ref, end=self.target, pulse=-self.target, coarse_end=-self.target)
        source = patch.object(check_pulse, "_REFERENCE", ref)
        source.start()
        self.addCleanup(source.stop)

    def test_pooled_vector_error_and_sign_per_request(self):
        # +x, -x, +y and a mixed field with negative mean mx.
        batch = np.zeros((4, *self.target.shape), dtype=np.float32)
        batch[0] = self.target
        batch[1] = -self.target
        batch[2, 1] = 1.
        batch[3, 0] = -1.
        batch[3, 0, :, :32] = 1.
        result = check_pulse.evaluate(batch)
        self.assertEqual(result, dict(error=1.5, agree=1, mean_mx=-.125, count=4))
        self.assertEqual(json.loads(json.dumps(result, allow_nan=False)), result)

    def test_partial_block_and_immutable_input(self):
        n = 2 * check_pulse._BLOCK + 1
        batch = np.broadcast_to(self.target, (n, *self.target.shape)).copy()
        batch[-1] *= -1.
        batch.flags.writeable = False
        result = check_pulse.evaluate(batch)
        self.assertEqual(result["count"], n)
        self.assertEqual(result["agree"], n - 1)
        self.assertAlmostEqual(result["error"], 2. / np.sqrt(n))
        self.assertAlmostEqual(result["mean_mx"], 1. - 2. / n)
        batch = batch.copy()
        batch[-1, 2, -1, -1] = np.nan
        with self.assertRaisesRegex(ValueError, "finite"):
            check_pulse.evaluate(batch)

    def test_squared_length_check_without_renormalization(self):
        near = self.target[None] * (1. + 1e-6)
        self.assertAlmostEqual(check_pulse.evaluate(near)["error"], 1e-6, places=14)
        for component in (0., 1. + 2e-6, 1. - 2e-6, np.inf, -np.inf, np.nan, 1e250):
            invalid = self.target[None].copy()
            invalid[0, 0, 1, 2] = component
            with self.subTest(component=component), self.assertRaises(ValueError):
                check_pulse.evaluate(invalid)

    def test_invalid_shape_and_dtype(self):
        for array in (self.target, np.empty((0, 3, 32, 128)), np.empty((1, 32, 128, 3)),
                      self.target[None].astype(complex), self.target[None].astype(bool),
                      self.target[None].astype(object), self.target[None].astype(str)):
            with self.subTest(shape=array.shape, dtype=array.dtype), self.assertRaises(ValueError):
                check_pulse.evaluate(array)


class PulseFileTests(unittest.TestCase):
    def test_cli_with_packaged_reference(self):
        tool = Path(cli.__file__).resolve()
        with np.load(check_pulse._REFERENCE, allow_pickle=False) as data:
            end = data["end"]
        self.assertEqual(end.shape, (3, 32, 128))
        self.assertEqual(end.dtype, np.float64)
        expected = check_pulse.evaluate(end[None])
        self.assertEqual(expected["error"], 0.)
        self.assertEqual(expected["agree"], 1)
        self.assertAlmostEqual(expected["mean_mx"], float(end[0].mean()))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "outputs.npy"
            command = [sys.executable, "-B", str(tool), str(path)]
            np.save(path, end[None])
            ok = subprocess.run(command, cwd=tmp, text=True, capture_output=True, timeout=15)
            self.assertEqual(ok.returncode, 0, ok.stderr)
            self.assertEqual(json.loads(ok.stdout), expected)
            np.save(path, np.zeros_like(end[None]))
            bad = subprocess.run(command, cwd=tmp, text=True, capture_output=True, timeout=15)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn("unit vector", bad.stderr)
            self.assertEqual(bad.stdout, "")


if __name__ == "__main__":
    unittest.main()
