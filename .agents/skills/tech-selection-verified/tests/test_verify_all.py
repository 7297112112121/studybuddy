import copy
import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import common
import verify_all

FIXTURE = json.loads(
    (ROOT / "tests" / "fixtures" / "mock_responses.json").read_text(encoding="utf-8")
)


def candidate(name, ecosystem="npm", version="1.0.0", claim_type="existence"):
    statements = {
        "existence": "package exists in the public registry under this exact name",
        "version_claim": "claimed version exists in the public registry metadata",
        "license": "package license is declared as SPDX in registry metadata",
        "vulnerability": "package has no critical or high vulnerabilities in OSV.dev",
        "repo_activity": "repository is not archived and has recent commits",
        "release_freshness": "latest stable release was published within twelve months",
    }
    return {
        "name": name,
        "ecosystem": ecosystem,
        "claimed_version": version,
        "claims_to_verify": [
            {
                "type": claim_type,
                "statement": statements.get(claim_type, statements["existence"]),
            }
        ],
    }


class VerifyAllTests(unittest.TestCase):
    def setUp(self):
        self._original_now = common.current_utc
        common.current_utc = lambda: datetime(2026, 12, 20, tzinfo=timezone.utc)
        self.addCleanup(setattr, common, "current_utc", self._original_now)
        for patcher, side_effect in (
            (mock.patch.object(common, "http_get_json", side_effect=self._get), None),
            (mock.patch.object(common, "http_get_text", side_effect=self._text), None),
            (mock.patch.object(common, "http_post_json", side_effect=self._post), None),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.policy = common.load_policy(None)

    def _lookup(self, key):
        if key in FIXTURE["errors"]:
            return None, copy.deepcopy(FIXTURE["errors"][key])
        if key in FIXTURE["responses"]:
            return copy.deepcopy(FIXTURE["responses"][key]["body"]), None
        raise AssertionError(f"unexpected mock request: {key}")

    def _get(self, url, headers=None, timeout=None):
        return self._lookup("GET " + url)

    def _text(self, url, headers=None, timeout=None):
        raise AssertionError(f"unexpected text request: {url}")

    def _post(self, url, payload=None, headers=None, timeout=None):
        name = ((payload or {}).get("package") or {}).get("name", "")
        return self._lookup(f"POST {url}|{name}")

    def test_01_real_packages_pass(self):
        payload = verify_all.verify_candidates(
            [
                candidate("lodash", "npm", "4.17.21"),
                candidate("requests", "pypi", "2.32.3"),
            ],
            self.policy,
        )
        self.assertEqual(payload["overall_verdict"], "COMPLETE")
        self.assertEqual(payload["exit_code"], 0)
        self.assertEqual(len(payload["results"]), 2)
        for result in payload["results"]:
            self.assertEqual(result["verdict"], "PASS", result)
            self.assertTrue(result["verification_complete"])

    def test_02_fictional_package_hallucination(self):
        payload = verify_all.verify_candidates(
            [candidate("totally-not-a-real-pkg-xyz", "npm", "1.0.0")],
            self.policy,
        )
        result = payload["results"][0]
        self.assertEqual(result["verdict"], "DISQUALIFIED_BY_FACT")
        self.assertIn("HALLUCINATION_DETECTED", result["disqualifying_facts"])
        self.assertEqual(payload["overall_verdict"], "NO_VERIFIED_CANDIDATE")
        self.assertEqual(payload["exit_code"], 2)

    def test_03_typosquat_danger_when_nonexistent(self):
        payload = verify_all.verify_candidates(
            [candidate("lodas", "npm", "1.0.0")], self.policy
        )
        result = payload["results"][0]
        typo = result["checks"]["typosquat"]
        self.assertEqual(typo["status"], "FAIL")
        self.assertEqual(typo.get("risk"), "DANGER")
        self.assertIn("DANGER", typo["evidence"])
        self.assertEqual(typo["nearest"], "lodash")
        self.assertLessEqual(typo["distance"], 2)

    def test_04_claimed_version_not_exists(self):
        payload = verify_all.verify_candidates(
            [candidate("lodash", "npm", "9.9.9")], self.policy
        )
        result = payload["results"][0]
        version = result["checks"]["version_claim"]
        self.assertEqual(version["status"], "FAIL")
        self.assertEqual(version["code"], "VERSION_CLAIM_FALSE")
        self.assertIn("VERSION_CLAIM_FALSE", result["disqualifying_facts"])

    def test_05_critical_cve_fails(self):
        payload = verify_all.verify_candidates(
            [candidate("cve-critical-pkg", "npm", "1.0.0")], self.policy
        )
        result = payload["results"][0]
        vulns = result["checks"]["vulnerabilities"]
        self.assertEqual(vulns["status"], "FAIL")
        self.assertGreaterEqual(vulns["critical"], 1)
        self.assertIn("CRITICAL_VULNERABILITIES", result["disqualifying_facts"])

    def test_06_license_conflict_fails(self):
        payload = verify_all.verify_candidates(
            [candidate("gpl-pkg", "npm", "1.0.0")], self.policy
        )
        result = payload["results"][0]
        license_result = result["checks"]["license"]
        self.assertEqual(license_result["status"], "FAIL")
        self.assertEqual(license_result["spdx"], "GPL-3.0-only")
        self.assertFalse(license_result["compatible_with_org_policy"])
        self.assertIn("LICENSE_CONFLICT", result["disqualifying_facts"])
        self.assertIn("NON_NEGOTIABLE_CONFLICT", result["disqualifying_facts"])
        self.assertEqual(
            payload["overall_verdict"], "NO_CANDIDATE_MEETS_NON_NEGOTIABLES"
        )

    def test_07_archived_repository_fails(self):
        payload = verify_all.verify_candidates(
            [candidate("archived-pkg", "npm", "1.0.0")], self.policy
        )
        result = payload["results"][0]
        repo = result["checks"]["repo_activity"]
        self.assertTrue(repo["archived"])
        self.assertEqual(repo["status"], "FAIL")
        self.assertIn("REPO_ARCHIVED", result["disqualifying_facts"])

    def test_08_registry_timeout_is_incomplete_not_pass(self):
        payload = verify_all.verify_candidates(
            [candidate("timeout-pkg", "npm", "1.0.0")], self.policy
        )
        result = payload["results"][0]
        self.assertEqual(result["checks"]["existence"]["status"], "UNKNOWN")
        self.assertEqual(result["verdict"], "VERIFICATION_INCOMPLETE")
        self.assertFalse(result["verification_complete"])
        self.assertEqual(payload["overall_verdict"], "VERIFICATION_INCOMPLETE")
        self.assertEqual(payload["exit_code"], 3)
        self.assertNotEqual(result["verdict"], "PASS")

    def test_09_all_candidates_eliminated_no_verified_candidate(self):
        payload = verify_all.verify_candidates(
            [
                candidate("totally-fake-alpha", "npm", "1.0.0"),
                candidate("totally-fake-beta", "npm", "1.0.0"),
            ],
            self.policy,
        )
        self.assertEqual(payload["overall_verdict"], "NO_VERIFIED_CANDIDATE")
        self.assertEqual(payload["exit_code"], 2)
        self.assertEqual(payload["eligible_candidates"], [])

    def test_10_decision_card_fields_complete(self):
        candidates = [
            candidate("lodash", "npm", "4.17.21"),
            candidate("totally-not-a-real-pkg-xyz", "npm", "1.0.0"),
        ]
        payload = verify_all.verify_candidates(candidates, self.policy)
        card = verify_all.render_decision_card(payload, candidates)
        for heading in (
            "## 结论",
            "## 核验摘要",
            "## 为何不是其他候选",
            "## 未纳入比较的候选及淘汰原因",
            "## 人工复核项",
            "## 证据来源与查询时间",
        ):
            self.assertIn(heading, card)
        self.assertIn("HALLUCINATION_DETECTED", card)
        schema = json.loads(
            (ROOT / "assets" / "decision-card.schema.json").read_text(encoding="utf-8")
        )
        for field in (
            "conclusion",
            "verification_summary",
            "why_not_others",
            "eliminated_candidates",
            "manual_review",
            "evidence",
        ):
            self.assertIn(field, schema["required"])


if __name__ == "__main__":
    unittest.main()