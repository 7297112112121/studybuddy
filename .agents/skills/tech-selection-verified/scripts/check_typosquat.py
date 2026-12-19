#!/usr/bin/env python3
"""Deterministic typosquat/slopsquat proximity check."""
import json
import os
import sys

import common

POPULAR_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "references",
    "popular-packages.json",
)


def levenshtein(a, b):
    if a == b:
        return 0
    if len(a) < len(b):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for i, character_a in enumerate(a, 1):
        current = [i]
        for j, character_b in enumerate(b, 1):
            current.append(
                min(
                    previous[j] + 1,
                    current[j - 1] + 1,
                    previous[j - 1] + (character_a != character_b),
                )
            )
        previous = current
    return previous[-1]


def check(ecosystem, name, policy=None, existence_failed=False):
    queried_at = common.now_utc()
    try:
        with open(POPULAR_PATH, encoding="utf-8") as handle:
            data = json.load(handle)
    except Exception as exc:
        return {
            "status": "UNKNOWN",
            "nearest": "",
            "distance": -1,
            "evidence": f"popular package list unreadable: {type(exc).__name__}: {exc}",
            "queried_at": queried_at,
            "source": POPULAR_PATH,
        }
    config = (policy or common.DEFAULT_POLICY).get("typosquat") or {}
    max_distance = int(config.get("max_distance", 2))
    block = (data.get("ecosystems") or {}).get(ecosystem) or {}
    packages = [str(item).lower() for item in (block.get("packages") or [])]
    aliases = {
        str(key).lower(): str(value)
        for key, value in (block.get("aliases") or {}).items()
    }
    target = name.strip().lower()
    candidates = [target]
    if target.startswith("@") and "/" in target:
        candidates.append(target.split("/", 1)[1])
    if target in aliases:
        return {
            "status": "PASS",
            "nearest": aliases[target],
            "distance": 0,
            "evidence": (
                f"'{name}' is a registered alias of popular package "
                f"'{aliases[target]}'"
            ),
            "queried_at": queried_at,
            "source": POPULAR_PATH,
        }
    if not packages:
        return {
            "status": "UNKNOWN",
            "nearest": "",
            "distance": -1,
            "evidence": f"no popular-package baseline configured for ecosystem '{ecosystem}'",
            "queried_at": queried_at,
            "source": POPULAR_PATH,
        }
    best_name, best_distance = "", 10 ** 9
    for candidate in candidates:
        for package in packages:
            distance = levenshtein(candidate, package)
            if distance < best_distance or (
                distance == best_distance and package < best_name
            ):
                best_name, best_distance = package, distance
        if best_distance == 0:
            break
    if best_distance == 0:
        return {
            "status": "PASS",
            "nearest": best_name,
            "distance": 0,
            "evidence": f"exact match with popular package baseline '{best_name}'",
            "queried_at": queried_at,
            "source": POPULAR_PATH,
        }
    if best_distance <= max_distance:
        if existence_failed:
            return {
                "status": "FAIL",
                "risk": "DANGER",
                "nearest": best_name,
                "distance": best_distance,
                "evidence": (
                    f"DANGER: '{name}' is Levenshtein {best_distance} from popular "
                    f"package '{best_name}' AND does not exist in registry "
                    "(possible slopsquat/typosquat)"
                ),
                "queried_at": queried_at,
                "source": POPULAR_PATH,
                "code": "TYPOSQUAT_DANGER",
                "codes": ["TYPOSQUAT_DANGER"],
            }
        return {
            "status": "WARN",
            "risk": "WARN",
            "nearest": best_name,
            "distance": best_distance,
            "evidence": (
                f"'{name}' is Levenshtein {best_distance} from popular package "
                f"'{best_name}'; manual confirmation required"
            ),
            "queried_at": queried_at,
            "source": POPULAR_PATH,
        }
    return {
        "status": "PASS",
        "nearest": best_name,
        "distance": best_distance,
        "evidence": (
            f"nearest popular package '{best_name}' is Levenshtein "
            f"{best_distance} away (threshold {max_distance})"
        ),
        "queried_at": queried_at,
        "source": POPULAR_PATH,
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    parser.add_argument("--existence-failed", action="store_true")
    args = parser.parse_args(argv)
    result = check(
        args.ecosystem,
        args.name,
        common.load_policy(args.policy),
        args.existence_failed,
    )
    common.emit(common.single_result(args.ecosystem, args.name, "typosquat", result), args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())