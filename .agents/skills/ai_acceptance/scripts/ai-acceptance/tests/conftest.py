"""AXY-53 工具测试夹具：将工具目录加入导入路径并提供场景/授权助手。"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

TOOL_DIR = Path(__file__).resolve().parent.parent
if str(TOOL_DIR) not in sys.path:
    sys.path.insert(0, str(TOOL_DIR))


DEFAULT_AUTH = {
    "scenario": "demo",
    "task": "AXY-53",
    "model_config": "验收用模型配置",
    "allowed_models": ["qwen-plus"],
    "upstream": "https://upstream.test",
    "max_live_calls": 5,
    "allow_backfill": True,
}

DEFAULT_BODY = {
    "model": "qwen-plus",
    "messages": [{"role": "user", "content": "帮我规划今天的学习"}],
    "stream": False,
}


def write_auth(directory: Path, **overrides) -> Path:
    """在场景目录写授权清单并返回路径。"""
    directory.mkdir(parents=True, exist_ok=True)
    data = {**DEFAULT_AUTH, **overrides}
    path = directory / "authorization.json"
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


@pytest.fixture
def scenario_dir(tmp_path: Path) -> Path:
    directory = tmp_path / "demo"
    directory.mkdir(parents=True, exist_ok=True)
    return directory