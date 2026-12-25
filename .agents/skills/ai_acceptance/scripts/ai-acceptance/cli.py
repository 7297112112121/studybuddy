"""AI 验收录制/回放与诊断聚合命令行入口（AXY-53）。

用法（详细契约见 scripts/README.md）：
  python .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py proxy --mode record|replay|backfill --scenario <id>
      --scenario-dir <dir> [--upstream <url>] [--auth <path>] [--operator human|ai]
      [--purpose acceptance|ai-self-test] [--port <port>]
  python .agents/skills/ai_acceptance/scripts/ai-acceptance/cli.py bundle --scenario-dir <dir> --out <dir>
      [--session-file <path>] [--ui-artifacts <dir>]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

DEFAULT_PORT = 8130


def build_parser() -> argparse.ArgumentParser:
    """构造参数解析器。"""
    parser = argparse.ArgumentParser(prog="ai-acceptance")
    subparsers = parser.add_subparsers(dest="command", required=True)

    proxy_parser = subparsers.add_parser("proxy")
    proxy_parser.add_argument(
        "--mode", choices=("record", "replay", "backfill"), required=True
    )
    proxy_parser.add_argument("--scenario", required=True)
    proxy_parser.add_argument("--scenario-dir", required=True, type=Path)
    proxy_parser.add_argument("--upstream", default="")
    proxy_parser.add_argument("--auth", type=Path, default=None)
    proxy_parser.add_argument("--operator", default=None)
    proxy_parser.add_argument("--purpose", default=None)
    proxy_parser.add_argument("--host", default="127.0.0.1")
    proxy_parser.add_argument("--port", type=int, default=DEFAULT_PORT)

    bundle_parser = subparsers.add_parser("bundle")
    bundle_parser.add_argument("--scenario-dir", required=True, type=Path)
    bundle_parser.add_argument("--out", required=True)
    bundle_parser.add_argument("--session-file", type=Path, default=None)
    bundle_parser.add_argument("--ui-artifacts", type=Path, default=None)

    return parser


def _run_proxy(args: argparse.Namespace) -> int:
    import uvicorn

    from proxy import ProxyConfig, create_app
    from recording import acquire_scenario_lock

    config = ProxyConfig(
        scenario=args.scenario,
        mode=args.mode,
        scenario_dir=args.scenario_dir,
        upstream=args.upstream,
        auth_path=args.auth,
        operator=args.operator,
        purpose=args.purpose,
    )
    try:
        with acquire_scenario_lock(config.scenario_dir):
            app = create_app(config)
            uvicorn.run(app, host=args.host, port=args.port)
    except (OSError, ValueError) as error:
        print(f"ai-acceptance proxy failed: {error}", file=sys.stderr)
        return 2
    return 0


def _run_bundle(args: argparse.Namespace) -> int:
    from bundle import build_bundle

    try:
        session_data = None
        if args.session_file is not None:
            session_data = json.loads(
                args.session_file.read_text(encoding="utf-8")
            )
        build_bundle(
            args.scenario_dir,
            Path(args.out),
            session_data=session_data,
            ui_artifacts_dir=args.ui_artifacts,
        )
    except (OSError, ValueError) as error:
        print(f"ai-acceptance bundle failed: {error}", file=sys.stderr)
        return 2
    return 0


def main(argv: list[str] | None = None) -> int:
    """CLI 主入口；成功返回 0，配置/输入错误返回非 0。"""
    args = build_parser().parse_args(argv)
    if args.command == "proxy":
        return _run_proxy(args)
    if args.command == "bundle":
        return _run_bundle(args)
    print(f"unknown command: {args.command}", file=sys.stderr)
    return 2


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())