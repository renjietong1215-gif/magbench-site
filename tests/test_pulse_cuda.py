"""Tests for the optional batched PyTorch entry point."""

import contextlib
import io
from statistics import median
import unittest
from unittest.mock import patch

import numpy as np

from magbench import pulse
from tools import pulse_cuda as runner

torch = runner.torch


class EntryTests(unittest.TestCase):
    def test_schedule(self):
        for batch, streams in ((1, 1), (128, 2), (1024, 1)):
            runner._settings(batch, streams)
        for batch, streams in ((0, 1), (3, 1), (2048, 1), (16, 0), (512, 3)):
            with self.assertRaises(ValueError):
                runner._settings(batch, streams)

    def test_no_cuda_no_adapter_or_report(self):
        error = io.StringIO()
        with patch.object(runner, "torch", None), patch.object(runner, "_load") as load:
            with contextlib.redirect_stderr(error), self.assertRaises(SystemExit):
                runner.main(["my_model.py", "--streams", "2", "--graph", "--force"])
            load.assert_not_called()
        self.assertIn("No timing was recorded", error.getvalue())

    def test_delivery_and_parity_checks(self):
        x = np.zeros((2, 3, 32, 128), dtype=np.float32)
        x[:, 0] = 1.
        runner._check(x)
        self.assertEqual(runner._compare(x, x), (0., 0.))
        with self.assertRaisesRegex(ValueError, "Eager comparison"):
            runner._compare(-x, x)
        with self.assertRaises(ValueError):
            runner._check(x * .8)
        x[1, 0, 0, 0] = np.nan
        with self.assertRaises(ValueError):
            runner._check(x)


@unittest.skipIf(torch is None, "Optional PyTorch dependency")
class TensorTests(unittest.TestCase):
    def test_all_seed_pairs_survive_batching(self):
        n = pulse.REPEATS
        for batch in (1, 32, 128, 1024):
            ids = runner._seeds(batch)
            self.assertEqual(ids.dtype, torch.int64)
            self.assertTrue(ids.is_contiguous())
            self.assertEqual(ids.shape, (n // batch, 2, batch))
            for leg in (0, 1):
                self.assertEqual(ids[:, leg].flatten().tolist(),
                                 [n * (810251 + leg) + i for i in range(n)])

    def test_controls_restart_and_precision(self):
        field, on, off = pulse.inputs()
        x = torch.from_numpy(field).repeat(4, 1, 1, 1)
        seeds = runner._seeds(4)[5]
        times = []

        def predict(m0, *, params, time_ps, seeds):
            i = len(times)
            times.append(time_ps)
            self.assertEqual(params, (on, off)[i])
            self.assertEqual(seeds[0].item(), 1024 * (810251 + i) + 20)
            self.assertEqual(m0.dtype, torch.float32)
            params.clear()
            if not i:
                return 7 * x
            self.assertTrue(torch.equal(m0, torch.nn.functional.normalize(7 * x, dim=1)))
            return x * 3.

        out = runner._pair(predict, x, (on, off), seeds)
        self.assertEqual(times, [500., 9500.])
        self.assertEqual(on["J_A_m2"], 1.5e12)
        self.assertEqual(off["J_A_m2"], 0.)
        self.assertEqual(out.dtype, torch.float32)
        self.assertTrue(torch.equal(out, torch.nn.functional.normalize((3*x).double(), dim=1).float()))
        runner._check(out.numpy())

    def test_reject_bad_output_even_if_restart_ignored(self):
        x = torch.ones((2, 3, 32, 128))
        seeds = runner._seeds(2)[0]
        for bad in (x.numpy(), x.double(), x[0]):
            with self.assertRaisesRegex(ValueError, "500 ps"):
                runner._pair(lambda *_args, **_kwargs: bad, x, ({}, {}), seeds)
        for bad_time in (500., 9500.):
            def invalid(m0, *, params, time_ps, seeds):
                return torch.zeros_like(m0) if time_ps == bad_time else torch.ones_like(m0)

            out = runner._pair(invalid, x, ({}, {}), seeds)
            with self.assertRaisesRegex(ValueError, "nonzero"):
                runner._check(out.numpy())


@unittest.skipUnless(torch is not None and torch.cuda.is_available(), "Requires a CUDA GPU")
class DeviceTests(unittest.TestCase):
    def test_replay_reads_new_seeds_and_returns_all_rows(self):
        def predict(m0, *, params, time_ps, seeds):
            index = seeds.remainder(pulse.REPEATS)
            sign = (index < (300 if time_ps == 500 else 400)).float() * 2 - 1
            out = torch.zeros_like(m0)
            out[:, 0] = sign[:, None, None] * (1. if time_ps == 500 else m0[:, 0])
            return out

        for graph in (False, True):
            with self.subTest(graph=graph), torch.no_grad():
                metrics, info = runner._measure(predict, batch=128, streams=2, graph=graph)
                self.assertEqual(len(info["pass_seconds"]), 3)
                self.assertEqual(metrics["seconds"], median(info["pass_seconds"]))
                self.assertAlmostEqual(metrics["seconds"] * metrics["fields_per_s"], 1024.)
                # Only rows 300 through 399 change sign between legs.
                self.assertEqual(metrics["mean_mx"], (1024 - 200) / 1024)
                self.assertEqual(info["eager_max_abs"], 0.)


if __name__ == "__main__":
    unittest.main()
