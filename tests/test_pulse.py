"""Pulse schedule, restarted directions, and optional PyTorch adapter checks."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from examples import identity
from magbench import pulse, suite
from magbench.core import checked

try:
    import torch
except ImportError:
    torch = None


class PulseTests(unittest.TestCase):
    def test_standalone_report(self):
        self.assertEqual(suite.DIMENSIONS,
                         ("physics", "texture", "symmetry", "thermal", "generalization", "cost"))
        with patch.object(pulse, "perf_counter_ns", side_effect=(10, 1_000_000_010)):
            report = suite.evaluate(identity.predict, dimension="pulse", name=" Static ")
        self.assertEqual(report["protocol"], "MagBench-P2-v1")
        self.assertEqual(report["model"], "Static")
        self.assertEqual(list(report["dimensions"]), ["pulse"])
        metrics = report["dimensions"]["pulse"]
        self.assertEqual(set(metrics), {"seconds", "fields_per_s", "mean_mx", "error", "agree"})
        self.assertEqual(metrics["seconds"], 1.)
        self.assertEqual(metrics["fields_per_s"], 1024.)
        self.assertAlmostEqual(metrics["mean_mx"], .99269927)
        self.assertEqual(report, json.loads(json.dumps(report, allow_nan=False)))
        for options in (dict(system="film"), dict(stochastic=True)):
            with self.assertRaises(ValueError):
                suite.evaluate(identity.predict, dimension="pulse", **options)
        with self.assertRaisesRegex(ValueError, "Adapter failed"):
            suite.evaluate(lambda m, **kw: m[0], dimension="pulse")

    def test_cli_report_and_options(self):
        root = Path(__file__).resolve().parents[1]
        adapter = root / "examples/identity.py"
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "pulse.json"
            command = [sys.executable, "-B", "-m", "magbench", str(adapter), "--dimension", "pulse",
                       "--name", "Static", "--out", str(output)]
            for extra in (["--system", "film"], ["--stochastic"]):
                bad = subprocess.run(command + extra, cwd=root, text=True, capture_output=True, timeout=15)
                self.assertNotEqual(bad.returncode, 0)
                self.assertIn(extra[0], bad.stderr)
                self.assertFalse(output.exists())
            ok = subprocess.run(command, cwd=root, text=True, capture_output=True, timeout=15)
            self.assertEqual(ok.returncode, 0, ok.stderr)
            self.assertIn("Pulse on this machine", ok.stdout)
            report = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(report["protocol"], "MagBench-P2-v1")
            self.assertEqual(report["model"], "Static")
            self.assertEqual(report["adapter_sha256"], hashlib.sha256(adapter.read_bytes()).hexdigest())
            self.assertEqual(list(report["dimensions"]), ["pulse"])
            metrics = report["dimensions"]["pulse"]
            self.assertGreater(metrics["seconds"], 0.)
            self.assertAlmostEqual(metrics["fields_per_s"] * metrics["seconds"], 1024.)
            self.assertAlmostEqual(metrics["mean_mx"], .99269927)

    def test_controls_and_initial_field(self):
        m0, on, off = pulse.inputs()
        self.assertEqual(m0.shape, (3, 32, 128))
        self.assertEqual(hashlib.sha256(m0.astype("<f4")).hexdigest(),
                         "fd132319549c489b013945f295c3fb0cac8774d38d2f7b7094a371d406a38c55")
        self.assertEqual(on["B_T"], (0., 0., 0.))
        self.assertEqual((on["temperature_K"], on["Ms_A_m"], on["alpha"]), (0., 7e5, .02))
        self.assertEqual((on["J_A_m2"], on["fixed_py"], on["polarization"]), (1.5e12, -1., .62))
        self.assertEqual((on["mask_x_m"], on["mask_y_m"], on["mask_halfwidth_m"]),
                         (64e-9, 0., 64e-9))
        self.assertEqual(off, dict(on, J_A_m2=0.))

    def test_warmup_repeats_restart_and_clock(self):
        m0, on, off = pulse.inputs()
        calls = []

        def predict(state, *, system, params, time_ps, seed, samples):
            self.assertEqual((system, samples), ("film", 1))
            leg = len(calls) % 2
            i = max(0, len(calls) // 2 - 1)
            self.assertEqual(seed, 1024 * (810251 + leg) + i)
            self.assertEqual(time_ps, (500., 9500.)[leg])
            self.assertEqual(params, (on, off)[leg])
            self.assertTrue(np.array_equal(state, m0 if not leg else mid))
            params.clear()
            state.fill(0.)
            # The extra warm-up and all first legs must be excluded from mean_mx.
            if leg:
                state[0] = 4. if len(calls) < 2 else -4.
            else:
                state[1] = 4.
            calls.append(seed)
            return state

        mid = np.zeros_like(m0)
        mid[1] = 1.
        ticks = []

        def clock():
            ticks.append(len(calls))
            return len(ticks) * 2_000_000_000

        with patch.object(pulse, "perf_counter_ns", side_effect=clock):
            metrics = pulse.evaluate(checked(predict))
        self.assertEqual(ticks, [2, 2050])
        self.assertEqual(len(set(calls[2:])), 2048)
        self.assertEqual(metrics.pop("agree"), 0)
        self.assertGreater(metrics.pop("error"), 1.9)
        self.assertEqual(metrics, {"seconds": 2., "fields_per_s": 512., "mean_mx": -1.})


@unittest.skipIf(torch is None, "Optional PyTorch examples")
class PulseAdapterTests(unittest.TestCase):
    def test_current_map_and_contact_features(self):
        from examples import reference
        m0, on, off = pulse.inputs()
        x = torch.from_numpy(m0)
        j = reference.magnex.current_map(x, on)
        expected = torch.zeros_like(j)
        expected[:, 64:97] = 1
        self.assertTrue(torch.equal(j, expected))
        self.assertFalse(reference.magnex.current_map(x, off).any())
        self.assertTrue(torch.equal(reference.magnex.current_map(x, dict(on, fixed_py=1.)), -j))
        # At a cell centre exactly on either boundary the mask is open.
        grid = dict(on, mask_x_m=0., mask_halfwidth_m=1., cell_m=(1., 1., 1.))
        self.assertEqual(int(reference.magnex.current_map(x, grid, (3, 3)).sum()), 1)
        a, _ = reference._encode(x, on, 500.)
        b, _ = reference._encode(x, off, 9500.)
        torch.testing.assert_close(a[12:19], x.new_tensor([1., -1., 0., .62, .25, 0., .25]))
        self.assertEqual(b[12].item(), 0.)
        self.assertTrue(torch.equal(a[13:23], b[13:23]))

    def test_torque_direction_and_support(self):
        from examples import magnex
        _, on, off = pulse.inputs()
        m = torch.zeros((1, 3, 32, 128))
        m[:, 0] = 1.
        torque = magnex._spin_transfer(m, on["alpha"])
        torch.testing.assert_close(torque[0, :, 0, 0], m.new_tensor([0., -1., -.02]))

        def zero_field(state, geometry):
            return torch.zeros_like(state)

        a = magnex._integrate(zero_field, m, on, .125, None)
        b = magnex._integrate(zero_field, m, off, .125, None)
        torch.testing.assert_close(b, m)
        self.assertLess(float(a[0, 1, 16, 80]), -.004)
        self.assertLess(float(a[0, 2, 16, 80]), 0.)
        torch.testing.assert_close(a[..., :40], b[..., :40])


if __name__ == "__main__":
    unittest.main()
