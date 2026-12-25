"""AXY-53 CLI 参数契约测试。"""

from __future__ import annotations

import cli


def test_parser_accepts_proxy_record_arguments() -> None:
    parser = cli.build_parser()

    args = parser.parse_args(
        [
            "proxy",
            "--mode",
            "record",
            "--scenario",
            "demo",
            "--scenario-dir",
            "reports/ai-acceptance/demo",
            "--upstream",
            "https://upstream.test",
            "--auth",
            "reports/ai-acceptance/demo/authorization.json",
            "--operator",
            "human",
            "--purpose",
            "acceptance",
            "--port",
            "8130",
        ]
    )

    assert args.command == "proxy"
    assert args.mode == "record"
    assert args.operator == "human"
    assert args.purpose == "acceptance"
    assert args.port == 8130


def test_parser_accepts_bundle_arguments() -> None:
    parser = cli.build_parser()

    args = parser.parse_args(
        [
            "bundle",
            "--scenario-dir",
            "reports/ai-acceptance/demo",
            "--out",
            "reports/ai-acceptance/demo/bundle-1",
            "--ui-artifacts",
            "reports/ai-acceptance/demo/ui",
        ]
    )

    assert args.command == "bundle"
    assert args.out.endswith("bundle-1")