"""Local FLARE pulse scheduling, exact validation and optional device tests."""

from contextlib import redirect_stderr
from hashlib import sha256
import io
import os
from pathlib import Path
from statistics import median
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from magbench import pulse
from tools import flare_pulse as runner

torch = runner.torch


class EntryTests(unittest.TestCase):
    def test_batch_stream_combinations(self):
        for batch, streams in ((1, 1), (128, 2), (256, 4), (128, 8), (1024, 1)):
            runner._settings(batch, streams)
        for batch, streams in ((0, 1), (3, 2), (128, 0), (128, 3), (512, 4), (1024, 2)):
            with self.assertRaises(ValueError):
                runner._settings(batch, streams)

    def test_checkpoint_directory(self):
        with patch.dict(os.environ, {"MAGBENCH_WEIGHTS": "my-weights"}):
            self.assertEqual(runner._checkpoint(), Path("my-weights/flare-film.pt"))
            del os.environ["MAGBENCH_WEIGHTS"]
            self.assertEqual(runner._checkpoint(), Path("weights/flare-film.pt"))

    def test_cpu_fails_before_loading_or_writing(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "run.json"
            err = io.StringIO()
            with (patch.object(runner, "torch", None), patch.object(runner, "_checkpoint") as path,
                  redirect_stderr(err), self.assertRaises(SystemExit)):
                runner.main(["--out", str(out), "--graph", "--streams", "4"])
            path.assert_not_called()
            self.assertIn("CUDA GPU", err.getvalue())
            self.assertIn("No timing was recorded", err.getvalue())
            self.assertFalse(out.exists())

    def test_last_row_must_match_bitwise(self):
        shape = (pulse.REPEATS, 3, 32, 128)
        rows = np.zeros((pulse.REPEATS, 3, 1, 1), dtype=np.float32)
        rows[:, 0] = 1.
        a = np.broadcast_to(rows, shape)
        b = np.broadcast_to(rows.copy(), shape)
        runner._require_exact(a, b)
        rows[-1, 0] = np.nextafter(np.float32(1.), np.float32(0.))
        with self.assertRaisesRegex(ValueError, "eager base"):
            runner._require_exact(a, b)
        rows[-1, 0] = 1.
        rows[-1, 1] = -0.
        with self.assertRaisesRegex(ValueError, "eager base"):
            runner._require_exact(a, b)
        with self.assertRaisesRegex(ValueError, "1,024"):
            runner._require_exact(a[:-1], b[:-1])


@unittest.skipIf(torch is None, "Optional PyTorch dependency")
class TensorTests(unittest.TestCase):
    def test_global_latents_independent_of_batching(self):
        device = torch.device("cpu")
        before = torch.random.get_rng_state()
        full = runner._noise(device, 5, 1019)
        split = torch.cat((runner._noise(device, 3, 1019), runner._noise(device, 2, 1022)), dim=1)
        self.assertTrue(torch.equal(full, split))
        self.assertTrue(torch.equal(before, torch.random.get_rng_state()))
        for leg in (0, 1):
            generator = torch.Generator().manual_seed(1024 * (810251 + leg) + 1023)
            reference = torch.empty(3, 32, 128).normal_(generator=generator)
            self.assertTrue(torch.equal(full[leg, -1], reference))
        with self.assertRaises(ValueError):
            runner._noise(device, 2, 1023)

    def test_controls_and_restart(self):
        m0, on, off = pulse.inputs()
        x = torch.from_numpy(m0).repeat(2, 1, 1, 1)
        z = runner._noise(x.device, 2)
        controls = runner._controls(x, on, off)
        self.assertEqual(controls[0][0].shape, (2, 27))
        self.assertEqual(controls[0][1].shape, (2, 1, 32, 128))
        self.assertEqual(int(controls[0][1].sum()), 2 * 1056)
        self.assertFalse(controls[1][1].any())
        self.assertEqual(controls[0][0][0, 12], 1.)
        self.assertEqual(controls[1][0][0, 12], 0.)
        calls = []

        class Model:
            def segment(self, state, noise, features, current, variant):
                calls.append((state, noise, variant))
                return state + noise

        delivered = runner._pair(Model(), x, z, controls, "reuse")
        mid = torch.nn.functional.normalize(x + z[0], dim=1)
        expected = torch.nn.functional.normalize((mid + z[1]).double(), dim=1).float()
        self.assertTrue(torch.equal(delivered, expected))
        self.assertTrue(torch.equal(calls[1][0], mid))
        self.assertEqual(len(calls), 2)
        for i, (_, noise, variant) in enumerate(calls):
            self.assertEqual(variant, "reuse")
            self.assertTrue(torch.equal(noise, z[i]))


@unittest.skipUnless(torch is not None and torch.cuda.is_available(), "Requires CUDA")
class DeviceTests(unittest.TestCase):
    def test_three_passes_with_fresh_device_noise_and_graph_replay(self):
        class Model:
            def segment(self, x, z, features, current, variant):
                return x + z

        device = torch.device("cuda", torch.cuda.current_device())
        expected_digest = None
        for graph, streams in ((False, 1), (True, 2), (True, 4), (True, 8)):
            with (self.subTest(graph=graph, streams=streams), torch.no_grad(),
                  patch.object(runner, "_noise", wraps=runner._noise) as draws):
                metrics, info = runner._measure(Model(), 128, streams, graph, "reuse", device)
                self.assertEqual(sum(c.args[1] == 1024 for c in draws.call_args_list), 3)
                self.assertEqual(info["eager_rows"], 1024)
                self.assertTrue(info["eager_exact"])
                self.assertEqual(metrics["seconds"], median(info["pass_seconds"]))
                self.assertAlmostEqual(metrics["seconds"] * metrics["fields_per_s"], 1024.)
                self.assertEqual(set(metrics), {"seconds", "fields_per_s", "error", "agree", "mean_mx"})
                if expected_digest is None:
                    m0, on, off = pulse.inputs()
                    x = torch.empty((1024, *m0.shape), dtype=torch.float32, pin_memory=True)
                    x.copy_(torch.from_numpy(m0))
                    base = runner._base(Model(), device, x, on, off, 128)
                    expected_digest = sha256(base.tobytes()).hexdigest()
                self.assertEqual(info["output_sha256"], expected_digest)


if __name__ == "__main__":
    unittest.main()
