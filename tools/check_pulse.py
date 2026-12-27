"""Compare full 10 ns endpoint fields with the MagBench pulse reference.

Run `python tools/check_pulse.py outputs.npy` from the evaluation kit root.
Save the delivered unit directions as a real array of shape (N, 3, 32, 128),
with Cartesian components in x, y, z order. The file is read in small blocks.

Every row uses one common 0 K film, one localized 0.5 ns current pulse, then
9.5 ns of relaxation at zero current. The reference is a single numerical
endpoint on the same grid. Repeats measure predictions for that one drive.

The JSON output gives the pooled RMS vector error, the number of fields with
the same sign of spatially averaged mx as the reference, the mean mx over
all rows and cells, and the number of rows. This check measures no timings.
"""

import argparse
import json
from pathlib import Path
import sys

import numpy as np

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from magbench.pulse_accuracy import evaluate


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("outputs", type=Path, help="NumPy .npy file of normalized terminal fields")
    args = parser.parse_args(argv)
    try:
        if args.outputs.suffix.lower() != ".npy":
            raise ValueError("Pass a .npy file containing one array")
        fields = np.load(args.outputs, mmap_mode="r", allow_pickle=False)
        if isinstance(fields, np.lib.npyio.NpzFile):
            fields.close()
            raise ValueError("Expected one .npy array, received an archive")
        metrics = evaluate(fields)
    except (OSError, ValueError, KeyError, EOFError) as exc:
        parser.error(str(exc))
    print(json.dumps(metrics, allow_nan=False))


if __name__ == "__main__":
    main()
