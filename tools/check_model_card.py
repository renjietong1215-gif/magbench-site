"""Check MB9-v1 submission metadata offline. Never execute the adapter or fetch URLs."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit


COUNTS = {"film": {1: 48, 2: 48, 3: 48}, "spin": {4: 6, 5: 1, 6: 6},
          "wall": {7: 24, 8: 30, 9: 24}}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    require(isinstance(data, dict), f"{path} must contain a JSON object")
    return data


def fields(obj, keys, where):
    require(isinstance(obj, dict), f"{where} must be an object")
    for key in keys.split():
        value = obj.get(key)
        label = f"{where}.{key}"
        require(isinstance(value, str) and value.strip(), f"{label} needs a nonempty string")
        if key.endswith("sha256"):
            require(re.fullmatch(r"[a-fA-F0-9]{64}", value), f"{label} needs 64 hex digits")
        if key.endswith("url"):
            parts = urlsplit(value)
            require(parts.scheme == "https" and parts.hostname and parts.username is None
                    and not any(c.isspace() for c in value),
                    f"{label} needs an HTTPS URL without credentials")


def check_card(card):
    fields(card, "model adapter adapter_sha256 code_url code_version training_data "
           "method limitations environment command result_url", "card")
    require(card.get("protocol") == "MB9-v1", "Expected protocol MB9-v1")
    require(len(card["model"]) <= 64 and card["model"].isprintable(),
            "model must be printable and at most 64 characters")
    path = card["adapter"]
    require(path.endswith(".py") and not re.search(r"[:\\]", path)
            and all(part not in ("", ".", "..", "~") for part in path.split("/")),
            "adapter must be a repository-relative Python path")
    if card["code_version"].startswith("sha256:"):
        require(card["code_version"][7:].lower() == card["adapter_sha256"].lower(),
                "Single-file code_version disagrees with adapter_sha256")
    systems = card.get("systems")
    require(systems in (["film"], ["spin"], ["wall"], list(COUNTS)),
            "Copy systems from the CLI report for a single system or all three")
    require(card.get("film_sampling") in ("point", "ensemble"),
            "film_sampling must be point or ensemble")
    weights, sources = card.get("weights"), card.get("sources")
    require(isinstance(weights, list), "Use a weights array, empty for an untrained baseline")
    for i, weight in enumerate(weights):
        fields(weight, "url version sha256 license", f"weights[{i}]")
    require(isinstance(sources, list) and sources, "Provide at least one source")
    for i, source in enumerate(sources):
        fields(source, "citation url", f"sources[{i}]")


def check_report(card, report):
    for key in ("protocol", "model", "systems", "film_sampling", "adapter_sha256"):
        require(report.get(key) == card[key], f"Report disagrees with card on {key}")
    expected = {g: n for s in card["systems"] for g, n in COUNTS[s].items()}
    cases = report.get("cases")
    require(isinstance(cases, list), "Report needs a cases array")
    ids = set()
    for row in cases:
        require(isinstance(row, dict) and type(row.get("gate")) is int
                and isinstance(row.get("case"), str) and row["case"].strip(),
                "Invalid gate or condition identifier")
        ids.add((row["gate"], row["case"]))
    require(len(ids) == len(cases) and Counter(g for g, _ in ids) == expected,
            "Missing, extra or duplicate conditions")
    rows = report.get("results")
    require(isinstance(rows, list) and len(rows) == len(expected)
            and all(isinstance(r, dict) and type(r.get("gate")) is int for r in rows)
            and {r["gate"]: r.get("count") for r in rows} == expected,
            "Report summary counts disagree with MB9-v1")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("card", type=Path, help="model card JSON")
    parser.add_argument("--adapter", type=Path, help="compare a local adapter's SHA-256")
    parser.add_argument("--report", type=Path, help="compare a local CLI report and its counts")
    args = parser.parse_args()
    try:
        card = read(args.card)
        check_card(card)
        if args.adapter:
            require(sha256(args.adapter.read_bytes()).hexdigest() == card["adapter_sha256"].lower(),
                    "Adapter file disagrees with adapter_sha256")
        if args.report:
            check_report(card, read(args.report))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Metadata checks passed for {card['model']} ({', '.join(card['systems'])}).")


if __name__ == "__main__":
    main()
