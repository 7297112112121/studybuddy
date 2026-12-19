#!/usr/bin/env python3
"""Deterministic repository activity/archived check."""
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
            "last_commit_days_ago": None,
            "archived": None,
            "source": source,
            "evidence": "package does not exist; repository activity cannot exist",
            "queried_at": queried_at,
            "code": "HALLUCINATION_DETECTED",
            "codes": ["HALLUCINATION_DETECTED"],
        }
    if meta.get("exists") is not True:
        return {
            "status": "UNKNOWN",
            "last_commit_days_ago": None,
            "archived": None,
            "source": source,
            "evidence": "registry metadata unavailable: " + common.error_text(meta.get("error")),
            "queried_at": queried_at,
        }
    repository = meta.get("repository")
    if not repository:
        return {
            "status": "UNKNOWN",
            "last_commit_days_ago": None,
            "archived": None,
            "source": source,
            "evidence": "no repository URL in registry metadata; activity cannot be verified",
            "queried_at": queried_at,
        }
    info = common.fetch_repo_info(repository)
    if not info.get("ok"):
        return {
            "status": "UNKNOWN",
            "last_commit_days_ago": None,
            "archived": None,
            "source": info.get("source") or repository,
            "evidence": "repository lookup failed: " + common.error_text(info.get("error")),
            "queried_at": queried_at,
        }
    checked_at = info.get("queried_at") or queried_at
    archived = bool(info.get("archived"))
    days = common.days_since(info.get("pushed_at") or info.get("last_activity_at"))
    config = pol.get("repo_activity") or {}
    stale_days = int(config.get("stale_days", 365))
    archived_verdict = str(config.get("archived_verdict", "FAIL")).upper()
    stale_verdict = str(config.get("stale_verdict", "WARN")).upper()
    base = {
        "last_commit_days_ago": days,
        "archived": archived,
        "source": info.get("source") or repository,
        "queried_at": checked_at,
    }
    if archived:
        if archived_verdict == "WARN":
            return {
                **base,
                "status": "WARN",
                "evidence": (
                    f"repository is archived ({repository}); no successor verified; "
                    "treat as maintenance risk"
                ),
            }
        return {
            **base,
            "status": "FAIL",
            "evidence": (
                f"repository is archived ({repository}); "
                "archived repo is disqualified by policy"
            ),
            "code": "REPO_ARCHIVED",
            "codes": ["REPO_ARCHIVED"],
        }
    if days is None:
        return {
            **base,
            "status": "UNKNOWN",
            "evidence": f"repository '{repository}' found but last commit time is unavailable",
        }
    if days > stale_days:
        if stale_verdict == "FAIL":
            return {
                **base,
                "status": "FAIL",
                "evidence": f"last commit {days} days ago exceeds {stale_days}-day threshold",
                "code": "REPO_STALE",
                "codes": ["REPO_STALE"],
            }
        return {
            **base,
            "status": "WARN",
            "evidence": (
                f"last commit {days} days ago exceeds {stale_days}-day threshold; "
                "claimed active maintenance is not supported"
            ),
        }
    return {
        **base,
        "status": "PASS",
        "evidence": (
            f"repository active: last commit {days} days ago, archived=false ({repository})"
        ),
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, common.load_policy(args.policy))
    common.emit(
        common.single_result(args.ecosystem, args.name, "repo_activity", result),
        args.out,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())