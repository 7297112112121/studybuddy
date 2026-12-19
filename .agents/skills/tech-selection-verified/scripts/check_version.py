#!/usr/bin/env python3
"""Deterministic claimed-version check."""
import re
import sys

import common

EXACT_RE = re.compile(r"^\d+(?:\.\d+)*(?:[-+][0-9A-Za-z.-]+)?$")
RANGE_RE = re.compile(
    r"^(?:\^|~|>=?|=)?\s*v?(\d+)(?:\.x|\.\*|\.\d+(?:\.\d+)?)?$",
    re.I,
)


def _clean_version(value):
    text = (value or "").strip()
    if re.match(r"^[vV]\d", text):
        text = text[1:]
    return text


def check(ecosystem, name, claimed_version, policy=None, metadata=None):
    meta = metadata if metadata is not None else common.get_metadata(ecosystem, name)
    queried_at = meta.get("queried_at") or common.now_utc()

    def out(status, evidence, resolved=None, code=None):
        item = {
            "status": status,
            "claimed": claimed_version or "",
            "resolved": resolved or "",
            "evidence": evidence,
            "queried_at": queried_at,
        }
        if code:
            item["code"] = code
            item["codes"] = [code]
        return item

    if meta.get("exists") is False:
        return out(
            "FAIL",
            "package does not exist in registry; version claim cannot be true",
            code="HALLUCINATION_DETECTED",
        )
    if meta.get("exists") is not True:
        return out(
            "UNKNOWN",
            "registry metadata unavailable: " + common.error_text(meta.get("error")),
        )
    versions = meta.get("versions") or {}
    latest = meta.get("latest_stable")
    claim = _clean_version(claimed_version)
    if not claim:
        return out("UNKNOWN", "claimed_version is empty; cannot verify version claim")
    if claim.lower() == "latest":
        if not latest:
            return out("UNKNOWN", "registry has no verifiable latest stable version")
        return out(
            "PASS",
            f"claim 'latest' resolves to registry latest stable {latest}",
            resolved=latest,
        )
    if EXACT_RE.match(claim):
        info = versions.get(claim)
        if info is None:
            return out(
                "FAIL",
                f"claimed version '{claim}' is not present in registry; "
                f"latest stable is '{latest}'",
                code="VERSION_CLAIM_FALSE",
            )
        if info.get("yanked"):
            return out(
                "FAIL",
                f"claimed version '{claim}' exists but is yanked",
                resolved=claim,
                code="YANKED_VERSION",
            )
        if not latest:
            return out(
                "UNKNOWN",
                f"claimed version '{claim}' exists, but registry latest stable is unavailable",
            )
        if common.version_major(claim) != common.version_major(latest):
            return out(
                "FAIL",
                f"claimed version '{claim}' major differs from registry latest stable '{latest}'",
                resolved=claim,
                code="VERSION_CLAIM_MATERIALLY_FALSE",
            )
        if claim != latest:
            return out(
                "WARN",
                f"claimed version '{claim}' exists; registry latest stable is '{latest}'",
                resolved=claim,
            )
        return out(
            "PASS",
            f"claimed version '{claim}' exists and matches registry latest stable",
            resolved=claim,
        )
    match = RANGE_RE.match(claim)
    if not match:
        return out(
            "UNKNOWN",
            f"claimed_version '{claim}' is not an exact version or major/range expression; "
            "cannot verify",
        )
    major = int(match.group(1))
    if not latest:
        return out(
            "UNKNOWN",
            "registry has no verifiable latest stable version for major comparison",
        )
    if common.version_major(latest) != major:
        return out(
            "FAIL",
            f"claimed major {major} differs from registry latest stable '{latest}'",
            code="VERSION_CLAIM_MATERIALLY_FALSE",
        )
    matching = [
        version
        for version, info in versions.items()
        if common.version_major(version) == major
        and not info.get("yanked")
        and not common.is_prerelease(version)
    ]
    if not matching:
        return out(
            "FAIL",
            f"no stable version in claimed major {major} exists; "
            f"latest stable is '{latest}'",
            code="VERSION_CLAIM_FALSE",
        )
    return out(
        "PASS",
        f"claimed major {major} matches registry latest stable '{latest}'",
        resolved=latest,
    )


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, args.version, common.load_policy(args.policy))
    common.emit(common.single_result(args.ecosystem, args.name, "version_claim", result), args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())