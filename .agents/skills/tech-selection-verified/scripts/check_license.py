#!/usr/bin/env python3
"""Deterministic SPDX license and org-policy check."""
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
            "spdx": "",
            "compatible_with_org_policy": False,
            "source": source,
            "evidence": "package does not exist; license cannot exist",
            "queried_at": queried_at,
            "code": "HALLUCINATION_DETECTED",
            "codes": ["HALLUCINATION_DETECTED"],
        }
    if meta.get("exists") is not True:
        return {
            "status": "UNKNOWN",
            "spdx": "",
            "compatible_with_org_policy": False,
            "source": source,
            "evidence": "registry metadata unavailable: " + common.error_text(meta.get("error")),
            "queried_at": queried_at,
        }
    spdx = common.normalize_license(meta.get("license"))
    repository = meta.get("repository")
    if not spdx and repository:
        info = common.fetch_repo_info(repository)
        if info.get("ok") and info.get("license"):
            spdx = common.normalize_license(info.get("license"))
            source = f"{source}; repository metadata {info.get('source')}"
    if not spdx:
        config = pol.get("org_non_negotiables") or {}
        unknown_policy = str(config.get("license_unknown", "UNKNOWN")).upper()
        if unknown_policy == "FAIL":
            return {
                "status": "FAIL",
                "spdx": "",
                "compatible_with_org_policy": False,
                "source": source,
                "evidence": "license metadata missing/unrecognized and policy forbids unknown licenses",
                "queried_at": queried_at,
                "code": "LICENSE_UNKNOWN",
                "codes": ["LICENSE_UNKNOWN"],
            }
        return {
            "status": "UNKNOWN",
            "spdx": "",
            "compatible_with_org_policy": False,
            "source": source,
            "evidence": "no SPDX license found in registry or repository metadata",
            "queried_at": queried_at,
        }
    config = pol.get("org_non_negotiables") or {}
    compatible, reason = common.license_compatible(
        spdx,
        config.get("allowed_licenses") or [],
        config.get("denied_licenses") or [],
    )
    if compatible:
        return {
            "status": "PASS",
            "spdx": spdx,
            "compatible_with_org_policy": True,
            "source": source,
            "evidence": f"SPDX '{spdx}' satisfies org policy ({reason})",
            "queried_at": queried_at,
        }
    return {
        "status": "FAIL",
        "spdx": spdx,
        "compatible_with_org_policy": False,
        "source": source,
        "evidence": f"SPDX '{spdx}' conflicts with org policy: {reason}",
        "queried_at": queried_at,
        "code": "LICENSE_CONFLICT",
        "codes": ["LICENSE_CONFLICT", "NON_NEGOTIABLE_CONFLICT"],
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, common.load_policy(args.policy))
    common.emit(common.single_result(args.ecosystem, args.name, "license", result), args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())