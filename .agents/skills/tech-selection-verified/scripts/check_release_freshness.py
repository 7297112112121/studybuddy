#!/usr/bin/env python3
"""Deterministic latest-stable release freshness check."""
import sys

import common


def check(ecosystem, name, policy=None, metadata=None):
    pol = policy or common.DEFAULT_POLICY
    meta = metadata if metadata is not None else common.get_metadata(ecosystem, name)
    queried_at = meta.get("queried_at") or common.now_utc()
    source = meta.get("source") or ""
    if meta.get("exists") is False:
        return {
            "status": "FAIL",
            "latest_release_days_ago": None,
            "source": source,
            "evidence": "package does not exist; release freshness cannot exist",
            "queried_at": queried_at,
            "code": "HALLUCINATION_DETECTED",
            "codes": ["HALLUCINATION_DETECTED"],
        }
    if meta.get("exists") is not True:
        return {
            "status": "UNKNOWN",
            "latest_release_days_ago": None,
            "source": source,
            "evidence": "registry metadata unavailable: " + common.error_text(meta.get("error")),
            "queried_at": queried_at,
        }
    latest = meta.get("latest_stable")
    if not latest:
        return {
            "status": "UNKNOWN",
            "latest_release_days_ago": None,
            "source": source,
            "evidence": "no stable release version found",
            "queried_at": queried_at,
        }
    info = (meta.get("versions") or {}).get(latest) or {}
    published = info.get("published_at")
    if not published:
        return {
            "status": "UNKNOWN",
            "latest_release_days_ago": None,
            "source": source,
            "evidence": f"publish time for latest stable '{latest}' unavailable",
            "queried_at": queried_at,
        }
    days = common.days_since(published)
    if days is None:
        return {
            "status": "UNKNOWN",
            "latest_release_days_ago": None,
            "source": source,
            "evidence": (
                f"publish time '{published}' for latest stable '{latest}' is unparseable"
            ),
            "queried_at": queried_at,
        }
    config = pol.get("release_freshness") or {}
    stale_days = int(config.get("stale_days", 365))
    stale_verdict = str(config.get("stale_verdict", "WARN")).upper()
    base = {
        "latest_release_days_ago": days,
        "latest_release_version": latest,
        "source": source,
        "queried_at": queried_at,
    }
    if days > stale_days:
        if stale_verdict == "FAIL":
            return {
                **base,
                "status": "FAIL",
                "evidence": (
                    f"latest stable '{latest}' released {days} days ago (> {stale_days}); "
                    "active-maintenance claim not supported"
                ),
                "code": "STALE_RELEASE",
                "codes": ["STALE_RELEASE"],
            }
        return {
            **base,
            "status": "WARN",
            "evidence": (
                f"latest stable '{latest}' released {days} days ago (> {stale_days}); "
                "active-maintenance claim not supported"
            ),
        }
    return {
        **base,
        "status": "PASS",
        "evidence": f"latest stable '{latest}' released {days} days ago",
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, common.load_policy(args.policy))
    common.emit(
        common.single_result(args.ecosystem, args.name, "release_freshness", result),
        args.out,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())