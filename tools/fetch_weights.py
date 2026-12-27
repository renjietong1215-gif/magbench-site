"""Download and verify MagBench P2 reference tensors in ./weights/."""

import argparse
import hashlib
from http.client import HTTPException
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.request import urlopen


RELEASE = "https://github.com/renjietong1215-gif/magbench-site/releases/download/p2-v2/"
MANIFEST = Path(__file__).resolve().parents[1] / "docs" / "downloads" / "weights.json"
MODELS = {
    "flare": "FLARE", "fno": "FNO", "unet": "U-Net",
    "ad": "Schaffer–Exl AD", "magnex": "MagneX", "neuralmag": "NeuralMAG",
}
SYSTEMS = ("film", "spin", "wall")
CHUNK = 1024 * 1024


def select(model, system):
    entries = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if not isinstance(entries, list):
        raise ValueError("Expected a list in weights.json")
    approved = {f"{m}-{s}.pt": (name, s) for m, name in MODELS.items() for s in SYSTEMS}
    index = {}
    for row in entries:
        name = row.get("file") if isinstance(row, dict) else None
        if (not isinstance(name, str) or name not in approved or name in index
                or approved[name] != (row.get("model"), row.get("system"))
                or type(row.get("bytes")) is not int or row["bytes"] <= 0
                or not isinstance(row.get("sha256"), str)
                or not re.fullmatch(r"[0-9a-f]{64}", row["sha256"])):
            raise ValueError("Invalid or duplicate entry in weights.json")
        index[name] = row
    names = [f"{m}-{s}.pt" for m in (MODELS if model == "all" else [model])
             for s in (SYSTEMS if system == "all" else [system])]
    for name in names:
        if name not in index:
            raise ValueError(f"Missing manifest entry for {name}")
    return [index[name] for name in names]


def verify(stream, row, output=None):
    digest = hashlib.sha256()
    received = 0
    while chunk := stream.read(CHUNK):
        received += len(chunk)
        if received > row["bytes"]:
            raise ValueError("file exceeds the expected size")
        digest.update(chunk)
        if output is not None:
            output.write(chunk)
    if received != row["bytes"]:
        raise ValueError(f"expected {row['bytes']} bytes, received {received}")
    if digest.hexdigest() != row["sha256"]:
        raise ValueError("SHA-256 mismatch")


def reuse(path, row):
    if path.is_symlink() or not path.is_file():
        raise ValueError("destination is not a regular file")
    try:
        with path.open("rb") as stream:
            verify(stream, row)
    except ValueError as exc:
        raise ValueError(f"existing file left untouched ({exc}). Move it aside to retry.") from exc
    print(f"Verified existing {path}")


def fetch(row):
    path = Path("weights") / row["file"]
    if path.is_symlink() or path.exists():
        return reuse(path, row)
    print(f"Downloading {path} ({row['bytes']:,} bytes)", flush=True)
    tmp = tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.",
                                      suffix=".part", delete=False)
    try:
        with tmp, urlopen(RELEASE + row["file"], timeout=60) as stream:
            verify(stream, row, tmp)
            tmp.flush()
            os.fsync(tmp.fileno())
        # An atomic link never replaces a file created by another process.
        try:
            os.link(tmp.name, path)
        except FileExistsError:
            return reuse(path, row)
        print(f"Verified and saved {path}")
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", choices=(*MODELS, "all"))
    parser.add_argument("system", choices=(*SYSTEMS, "all"))
    args = parser.parse_args()
    try:
        rows = select(args.model, args.system)
        Path("weights").mkdir(exist_ok=True)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    failed = 0
    for row in rows:
        try:
            fetch(row)
        except (OSError, HTTPException, ValueError) as exc:
            print(f"{row['file']}: {exc}", file=sys.stderr)
            failed += 1
    return int(failed > 0)


if __name__ == "__main__":
    sys.exit(main())
