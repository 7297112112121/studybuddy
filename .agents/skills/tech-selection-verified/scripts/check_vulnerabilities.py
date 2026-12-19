#!/usr/bin/env python3
"""Deterministic vulnerability check via OSV.dev."""
import math
import re
import sys

import common

OSV_URL = "https://api.osv.dev/v1/query"


def _roundup(value):
    return math.ceil((value - 1e-9) * 10) / 10


def cvss3_base_score(vector):
    if not isinstance(vector, str):
        return None
    metrics = {}
    for token in vector.split("/"):
        if ":" in token:
            key, value = token.split(":", 1)
            metrics[key] = value
    if not all(key in metrics for key in ("AV", "AC", "PR", "UI", "S", "C", "I", "A")):
        return None
    av = {"N": 0.85, "A": 0.62, "L": 0.55, "P": 0.2}.get(metrics["AV"])
    ac = {"L": 0.77, "H": 0.44}.get(metrics["AC"])
    ui = {"N": 0.85, "R": 0.62}.get(metrics["UI"])
    scope = metrics["S"]
    if scope not in ("U", "C"):
        return None
    pr = (
        {"N": 0.85, "L": 0.62, "H": 0.27}
        if scope == "U"
        else {"N": 0.85, "L": 0.68, "H": 0.5}
    ).get(metrics["PR"])
    cia = {"H": 0.56, "L": 0.22, "N": 0.0}
    confidentiality = cia.get(metrics["C"])
    integrity = cia.get(metrics["I"])
    availability = cia.get(metrics["A"])
    if None in (av, ac, ui, pr, confidentiality, integrity, availability):
        return None
    iss = 1 - (1 - confidentiality) * (1 - integrity) * (1 - availability)
    if scope == "U":
        impact = 6.42 * iss
        exploitability = 8.22 * av * ac * pr * ui
        if impact <= 0:
            return 0.0
        return _roundup(min(impact + exploitability, 10.0))
    impact = 7.52 * (iss - 0.029) - 3.25 * ((iss - 0.02) ** 15)
    exploitability = 8.22 * av * ac * pr * ui
    if impact <= 0:
        return 0.0
    return _roundup(min(1.08 * (impact + exploitability), 10.0))


def severity_of(vuln):
    raw = []
    database_specific = vuln.get("database_specific") or {}
    ecosystem_specific = vuln.get("ecosystem_specific") or {}
    for value in (database_specific.get("severity"), ecosystem_specific.get("severity")):
        if isinstance(value, str) and value.strip():
            raw.append(value.strip().upper())
    for item in vuln.get("severity") or []:
        if not isinstance(item, dict):
            continue
        score = item.get("score")
        number = None
        if isinstance(score, (int, float)):
            number = float(score)
        elif isinstance(score, str):
            text = score.strip()
            if re.match(r"^\d+(?:\.\d+)?$", text):
                number = float(text)
            elif text.startswith("CVSS:"):
                number = cvss3_base_score(text)
        if number is None:
            continue
        raw.append(
            "CRITICAL"
            if number >= 9.0
            else "HIGH"
            if number >= 7.0
            else "MEDIUM"
            if number >= 4.0
            else "LOW"
        )
    rank = {"CRITICAL": 3, "HIGH": 2, "MEDIUM": 1, "MODERATE": 1, "LOW": 0}
    values = []
    for item in raw:
        if item == "MODERATE":
            item = "MEDIUM"
        if item in rank:
            values.append(item)
    if not values:
        return None
    return max(values, key=lambda item: rank[item])


def _is_exempt(vuln, name, ecosystem, exemptions):
    ids = {vuln.get("id")} | set(vuln.get("aliases") or [])
    ids.discard(None)
    for item in exemptions or []:
        if not isinstance(item, dict):
            continue
        if item.get("name") != name or item.get("ecosystem") != ecosystem:
            continue
        if not item.get("reason") or not item.get("approved_by"):
            continue
        if ids & set(item.get("ids") or []):
            return item
    return None


def check(ecosystem, name, policy=None, metadata=None):
    pol = policy or common.DEFAULT_POLICY
    queried_at = common.now_utc()
    osv_ecosystem = common.OSV_ECOSYSTEM.get(ecosystem)
    if not osv_ecosystem:
        return {
            "status": "UNKNOWN",
            "critical": 0,
            "high": 0,
            "source": "OSV.dev",
            "queried_at": queried_at,
            "evidence": f"unsupported ecosystem for OSV: {ecosystem}",
        }
    data, err = common.http_post_json(
        OSV_URL,
        {"package": {"name": name, "ecosystem": osv_ecosystem}},
    )
    if err:
        return {
            "status": "UNKNOWN",
            "critical": 0,
            "high": 0,
            "source": "OSV.dev",
            "queried_at": queried_at,
            "evidence": "OSV.dev query failed: " + common.error_text(err),
        }
    if not isinstance(data, dict):
        return {
            "status": "UNKNOWN",
            "critical": 0,
            "high": 0,
            "source": "OSV.dev",
            "queried_at": queried_at,
            "evidence": "OSV.dev returned non-object payload",
        }
    vulns = data.get("vulns")
    if vulns is None:
        vulns = []
    if not isinstance(vulns, list):
        return {
            "status": "UNKNOWN",
            "critical": 0,
            "high": 0,
            "source": "OSV.dev",
            "queried_at": queried_at,
            "evidence": "OSV.dev payload 'vulns' is not a list",
        }
    critical = high = medium = low = 0
    unknown = []
    exempted = []
    details = []
    for vuln in vulns:
        if not isinstance(vuln, dict):
            continue
        vuln_id = vuln.get("id") or "UNKNOWN_ID"
        exemption = _is_exempt(
            vuln,
            name,
            ecosystem,
            pol.get("vulnerability_exemptions"),
        )
        severity = severity_of(vuln)
        if exemption:
            exempted.append(
                {
                    "id": vuln_id,
                    "severity": severity or "UNKNOWN",
                    "approved_by": exemption.get("approved_by"),
                    "reason": exemption.get("reason"),
                }
            )
            continue
        if severity == "CRITICAL":
            critical += 1
        elif severity == "HIGH":
            high += 1
        elif severity == "MEDIUM":
            medium += 1
        elif severity == "LOW":
            low += 1
        else:
            unknown.append(vuln_id)
        details.append(
            {
                "id": vuln_id,
                "aliases": vuln.get("aliases") or [],
                "severity": severity or "UNKNOWN",
                "summary": vuln.get("summary") or "",
            }
        )
    config = pol.get("vulnerabilities") or {}
    max_critical = int(config.get("max_critical", 0))
    max_high = int(config.get("max_high", 2))
    codes = []
    if critical > max_critical:
        codes.append("CRITICAL_VULNERABILITIES")
    if high > max_high:
        codes.append("HIGH_VULNERABILITIES")
    ids = [item["id"] for item in details]
    base = {
        "critical": critical,
        "high": high,
        "source": "OSV.dev",
        "queried_at": queried_at,
        "vulnerabilities": details,
        "exempted": exempted,
    }
    if codes:
        evidence = (
            f"critical={critical} (threshold max {max_critical}), "
            f"high={high} (threshold max {max_high}); IDs: {', '.join(ids) or 'n/a'}"
        )
        return {
            **base,
            "status": "FAIL",
            "evidence": evidence,
            "code": codes[0],
            "codes": codes,
        }
    if unknown:
        return {
            **base,
            "status": "UNKNOWN",
            "evidence": (
                "OSV.dev returned vulnerabilities with unclassifiable severity: "
                + ", ".join(unknown)
            ),
        }
    if exempted:
        return {
            **base,
            "status": "WARN",
            "evidence": (
                f"critical={critical}, high={high}; {len(exempted)} vulnerability(ies) "
                "explicitly exempted with reason/approver"
            ),
        }
    if high or medium:
        return {
            **base,
            "status": "WARN",
            "evidence": (
                f"critical={critical}, high={high}, medium={medium} "
                f"(below fail threshold); IDs: {', '.join(ids) or 'n/a'}"
            ),
        }
    if low:
        return {
            **base,
            "status": "PASS",
            "evidence": f"critical=0, high=0, low={low} (no critical/high)",
        }
    return {
        **base,
        "status": "PASS",
        "evidence": "OSV.dev returned no known vulnerabilities for this package name",
    }


def main(argv=None):
    parser = common.base_parser(__doc__)
    args = parser.parse_args(argv)
    result = check(args.ecosystem, args.name, common.load_policy(args.policy))
    common.emit(
        common.single_result(args.ecosystem, args.name, "vulnerabilities", result),
        args.out,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())