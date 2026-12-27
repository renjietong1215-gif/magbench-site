"""Minimal interface example. Replace the broadcast with model inference."""
import numpy as np


def predict(m0, *, system, params, time_ps, seed, samples):
    # m0 has shape (3, H, W). Load model weights once at module level.
    # The thermal task requests 1,024 endpoints for one initial direction.
    return np.broadcast_to(m0, (samples, *m0.shape))
