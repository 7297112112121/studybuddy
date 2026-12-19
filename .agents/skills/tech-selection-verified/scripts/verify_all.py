#!/usr/bin/env python3
"""Unified deterministic verification gate for tech selection candidates."""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common
import check_existence
import check_version
import check_typosquat
import check_vulnerabilities
import check_license
import check_repo_activity
import check_release_freshness

CLAIM_TYPES = {
    "existence",
    "version_claim",
    "license",
    "vulnerability",
    "repo_activity",
    "release_freshness",
    "typosquat",
}
VAGUE_CLAIMS = ("生态好", "社区活跃", "生态丰富", "社区大", "popular", "good ecosystem")


def validate_candidates(raw):
    items = raw.get("candidates") if isinstance(raw, dict) else raw
    if not isinstance(items, list) or not items:
        raise ValueError("candidates must be a non-empty list")
    result = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            raise ValueError(f"candidate[{index}] must be an object")
        name = item.get("name")
        ecosystem = item.get("ecosystem")
        claimed_version = item.get("claimed_version")
        if not isinstance(name, str) or not name.strip():
            raise ValueError(f"candidate[{index}].name must be a non-empty string")
        if ecosystem not in common.ALLOWED_ECOSYSTEMS:
            raise ValueError(
                f"candidate[{index}].ecosystem must be one of {common.ALLOWED_ECOSYSTEMS}"
            )
        if not isinstance(claimed_version, str) or not claimed_version.strip():
            raise ValueError(
                f"candidate[{index}].claimed_version must be a non-empty string"
            )
        claims = item.get("claims_to_verify")
        if not isinstance(claims, list) or not claims:
            raise ValueError(
                f"candidate[{index}].claims_to_verify must be a non-empty list"
            )
        for claim_index, claim in enumerate(claims):
            if not isinstance(claim, dict):
                raise ValueError(
                    f"candidate[{index}].claims_to_verify[{claim_index}] must be an object"
                )
            claim_type = claim.get("type")
            statement = claim.get("statement")
            if claim_type not in CLAIM_TYPES:
                raise ValueError(f"unsupported claim type: {claim_type}")
            if not isinstance(statement, str) or len(statement.strip()) < 8:
                raise ValueError(f"claim statement too short to be verifiable: {statement!r}")
            if any(vague in statement.lower() for vague in VAGUE_CLAIMS):
                raise ValueError(f"vague claim is not allowed: {statement!r}")
        result.append(item)
    return result


def _skipped(reason):
    return {
        "status": "UNKNOWN",
        "source": "",
        "evidence": reason,
        "queried_at": common.now_utc(),
    }


def run_candidate(candidate, policy):
    name = candidate["name"]
    ecosystem = candidate["ecosystem"]
    claimed = candidate["claimed_version"]
    meta = common.get_metadata(ecosystem, name)
    existence = check_existence.check(ecosystem, name, policy, metadata=meta)
    existence_failed = existence.get("status") == "FAIL"

    if existence_failed:
        typosquat = check_typosquat.check(ecosystem, name, policy, existence_failed=True)
        checks = {
            "existence": existence,
            "version_claim": _skipped("skipped: existence FAIL (candidate disqualified)"),
            "typosquat": typosquat,
            "vulnerabilities": _skipped("skipped: existence FAIL (candidate disqualified)"),
            "license": _skipped("skipped: existence FAIL (candidate disqualified)"),
            "repo_activity": _skipped("skipped: existence FAIL (candidate disqualified)"),
            "release_freshness": _skipped(
                "skipped: existence FAIL (candidate disqualified)"
            ),
        }
        disqualifying = ["HALLUCINATION_DETECTED"]
        if typosquat.get("risk") == "DANGER":
            disqualifying.append("TYPOSQUAT_DANGER")
        return {
            "candidate": name,
            "ecosystem": ecosystem,
            "claimed_version": claimed,
            "checks": checks,
            "verdict": "DISQUALIFIED_BY_FACT",
            "disqualifying_facts": disqualifying,
            "warnings": [],
            "verification_complete": True,
            "queried_at": common.now_utc(),
        }

    version = check_version.check(ecosystem, name, claimed, policy, metadata=meta)
    typosquat = check_typosquat.check(ecosystem, name, policy, existence_failed=False)
    vulnerabilities = check_vulnerabilities.check(ecosystem, name, policy, metadata=meta)
    license_result = check_license.check(ecosystem, name, policy, metadata=meta)
    repo = check_repo_activity.check(ecosystem, name, policy, metadata=meta)
    freshness = check_release_freshness.check(ecosystem, name, policy, metadata=meta)
    checks = {
        "existence": existence,
        "version_claim": version,
        "typosquat": typosquat,
        "vulnerabilities": vulnerabilities,
        "license": license_result,
        "repo_activity": repo,
        "release_freshness": freshness,
    }
    critical = set(policy.get("critical_checks") or [])
    disqualifying = []
    warnings = []
    unknown_critical = []
    for check_name, result in checks.items():
        status = result.get("status")
        if status == "FAIL":
            codes = result.get("codes") or (
                [result["code"]] if result.get("code") else []
            )
            if not codes:
                codes = [f"{check_name.upper()}_FAIL"]
            for code in codes:
                if code and code not in disqualifying:
                    disqualifying.append(code)
        elif status == "WARN":
            warnings.append(f"{check_name}: {result.get('evidence', '')}")
        elif status == "UNKNOWN":
            if check_name in critical:
                unknown_critical.append(check_name)
            else:
                warnings.append(
                    f"{check_name}: UNKNOWN — {result.get('evidence', '')}"
                )

    if disqualifying:
        verdict = "DISQUALIFIED_BY_FACT"
    elif unknown_critical:
        verdict = "VERIFICATION_INCOMPLETE"
    elif warnings:
        verdict = "PASS_WITH_WARNINGS"
    else:
        verdict = "PASS"
    return {
        "candidate": name,
        "ecosystem": ecosystem,
        "claimed_version": claimed,
        "checks": checks,
        "verdict": verdict,
        "disqualifying_facts": disqualifying,
        "warnings": warnings,
        "verification_complete": verdict != "VERIFICATION_INCOMPLETE",
        "queried_at": common.now_utc(),
    }


def verify_candidates(candidates, policy):
    results = [run_candidate(candidate, policy) for candidate in candidates]
    eligible = [r for r in results if r["verdict"] in ("PASS", "PASS_WITH_WARNINGS")]
    disqualified = [r for r in results if r["verdict"] == "DISQUALIFIED_BY_FACT"]
    incomplete = [r for r in results if r["verdict"] == "VERIFICATION_INCOMPLETE"]
    if incomplete:
        overall = "VERIFICATION_INCOMPLETE"
        exit_code = 3
    elif disqualified:
        if eligible:
            overall = "COMPLETE"
        elif all(
            "NON_NEGOTIABLE_CONFLICT" in r["disqualifying_facts"]
            for r in disqualified
        ):
            overall = "NO_CANDIDATE_MEETS_NON_NEGOTIABLES"
        else:
            overall = "NO_VERIFIED_CANDIDATE"
        exit_code = 2
    else:
        overall = "COMPLETE"
        exit_code = 0
    return {
        "schema_version": "1.0",
        "generated_at": common.now_utc(),
        "overall_verdict": overall,
        "exit_code": exit_code,
        "verification_complete": not incomplete,
        "results": results,
        "eligible_candidates": [r["candidate"] for r in eligible],
        "eliminated_candidates": [
            {
                "candidate": r["candidate"],
                "ecosystem": r["ecosystem"],
                "verdict": r["verdict"],
                "disqualifying_facts": r["disqualifying_facts"],
            }
            for r in results
            if r["verdict"] not in ("PASS", "PASS_WITH_WARNINGS")
        ],
    }


def render_decision_card(payload, candidates):
    results = payload["results"]
    lines = ["# 技术选型决策卡片", "", "## 结论", ""]
    if payload["overall_verdict"] in (
        "NO_VERIFIED_CANDIDATE",
        "NO_CANDIDATE_MEETS_NON_NEGOTIABLES",
        "VERIFICATION_INCOMPLETE",
    ):
        lines.append(f"- 结论：{payload['overall_verdict']}")
        lines.append("- 推荐：无（不得强行推荐未通过核验的候选）")
    else:
        eligible = [
            r for r in results if r["verdict"] in ("PASS", "PASS_WITH_WARNINGS")
        ]
        lines.append(f"- 结论：{payload['overall_verdict']}")
        lines.append(
            "- 推荐："
            + "、".join(f"{r['candidate']} ({r['verdict']})" for r in eligible)
        )
    lines += [
        "",
        "## 核验摘要",
        "",
        "| 候选 | 生态 | 结论 | 关键核验 |",
        "| --- | --- | --- | --- |",
    ]
    for result in results:
        checks = result["checks"]
        summary = "; ".join(
            f"{name}={checks.get(name, {}).get('status', 'UNKNOWN')}"
            for name in (
                "existence",
                "version_claim",
                "vulnerabilities",
                "license",
                "repo_activity",
                "release_freshness",
            )
        )
        lines.append(
            f"| {result['candidate']} | {result['ecosystem']} | "
            f"{result['verdict']} | {summary} |"
        )
    lines += ["", "## 为何不是其他候选", ""]
    eligible_results = [
        r for r in results if r["verdict"] in ("PASS", "PASS_WITH_WARNINGS")
    ]
    if not eligible_results:
        lines.append("- 无其他通过核验的候选。")
    else:
        for result in eligible_results:
            warning_text = (
                "; ".join(result["warnings"]) if result["warnings"] else "无"
            )
            lines.append(
                f"- {result['candidate']}：{result['verdict']}；警告：{warning_text}"
            )
    lines += ["", "## 未纳入比较的候选及淘汰原因", ""]
    eliminated = [
        r for r in results if r["verdict"] not in ("PASS", "PASS_WITH_WARNINGS")
    ]
    if not eliminated:
        lines.append("- 无。")
    else:
        for result in eliminated:
            facts = (
                ", ".join(result["disqualifying_facts"])
                if result["disqualifying_facts"]
                else result["verdict"]
            )
            lines.append(
                f"- {result['candidate']} ({result['ecosystem']})："
                f"{result['verdict']}；{facts}"
            )
            if "HALLUCINATION_DETECTED" in result["disqualifying_facts"]:
                lines.append("  - 该候选未通过存在性检查，仅记录于淘汰列表。")
    lines += ["", "## 人工复核项", ""]
    review = []
    for result in results:
        for warning in result["warnings"]:
            review.append(f"{result['candidate']}: {warning}")
        for check_name, check_result in result["checks"].items():
            if check_result.get("status") == "UNKNOWN" and check_name not in (
                "existence",
                "version_claim",
                "vulnerabilities",
                "license",
                "repo_activity",
            ):
                review.append(
                    f"{result['candidate']}: {check_name} UNKNOWN — "
                    f"{check_result.get('evidence', '')}"
                )
    if not review:
        review.append(
            "无额外人工复核项；请确认证据查询时间与组织策略版本。"
        )
    lines += [f"- {item}" for item in review]
    lines += ["", "## 证据来源与查询时间", ""]
    for result in results:
        lines.append(f"### {result['candidate']} ({result['ecosystem']})")
        for check_name, check_result in result["checks"].items():
            lines.append(
                f"- {check_name}: status={check_result.get('status')}; "
                f"source={check_result.get('source', '')}; "
                f"queried_at={check_result.get('queried_at', '')}; "
                f"evidence={check_result.get('evidence', '')}"
            )
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--policy", default=None)
    parser.add_argument("--out", default=None)
    parser.add_argument("--decision-card", default=None)
    args = parser.parse_args(argv)
    try:
        with open(args.candidates, encoding="utf-8") as handle:
            raw = json.load(handle)
        candidates = validate_candidates(raw)
        policy = common.load_policy(args.policy)
    except Exception as exc:
        print(
            json.dumps(
                {"error": f"{type(exc).__name__}: {exc}"},
                ensure_ascii=False,
            ),
            file=sys.stderr,
        )
        return 1
    payload = verify_candidates(candidates, policy)
    common.emit(payload, args.out)
    if args.decision_card:
        with open(args.decision_card, "w", encoding="utf-8") as handle:
            handle.write(render_decision_card(payload, candidates))
    return payload["exit_code"]


if __name__ == "__main__":
    sys.exit(main())