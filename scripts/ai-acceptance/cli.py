"""AI 验收录制/回放与诊断聚合命令行入口（AXY-53）。

用法（详细契约见 scripts/README.md）：
  python scripts/ai-acceptance/cli.py proxy --mode record|replay|backfill --scenario <id>
      --scenario-dir <dir> [--upstream <url>] [--auth <path>] [--operator human|ai]
      [--purpose acceptance|ai-self-test] [--port <port>]
  python scripts/ai-acceptance/cli.py bundle --scenario-dir <dir> --out <dir>
      [--session-file <path>] [--ui-artifacts <dir>]
"""

from __future__ import annotations

import argparse


def build_parser() -> argparse.ArgumentParser:
    """构造参数解析器。"""
    raise NotImplementedError("AXY-53 cli.build_parser")


def main(argv: list[str] | None = None) -> int:
    """CLI 主入口；成功返回 0，配置/输入错误返回非 0。"""
    raise NotImplementedError("AXY-53 cli.main")


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())