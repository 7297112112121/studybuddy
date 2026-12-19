#!/usr/bin/env python3
"""Deterministic package existence check."""
import sys

import common


def check(ecosystem, name, policy=None, metadata=None):
    meta = metadata if metadata is not None else common.get_metadata(ecosystem, name)
    queried_at = meta.get("queried_at") or common.now_utc()
    source = meta.get("source") or ""
    if meta.get("exists") is True:
        return {
            "status": "PASS",
            "source": source,
            "evidence": f"package '{name}' exists in {ecosystem} registry metadata",
            "queried_at": queried_at,
        }
    if meta.get("exists") is False:
        return {
            "status": "FAIL",
            "source": source,
            "evidence": (
                "registry returned not found (HTTP 404): "
                "package does not exist under this exact name/ecosystem"
            ),
            "queried_at": queried_at,
            "code": "HALLUCINATION_DETECTED",
            "codes": ["HALLUCINATION_DETECTED"],
        }
    err = meta.get("error") or {"kind": "unknown", "message": "no existence result"}
    return {
        "status": "UNKNOWN",
        "source": source,
        "evidence": "registry lookup unavailable: " + common.error_text(err),
        "queried_at": queried_at,
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, common.load_policy(args.policy))
    common.emit(common.single_result(args.ecosystem, args.name, "existence", result), args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())