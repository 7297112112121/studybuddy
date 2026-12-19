"""本地录制/回放代理 ASGI 契约（AXY-53）。"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

import httpx
from pydantic import BaseModel

Mode = Literal["record", "replay", "backfill"]

ERROR_HEADER = "x-ai-acceptance-result"
ERROR_MISMATCH = "mismatch"
ERROR_MISSING = "missing"
ERROR_AUTHORIZATION = "AUTHORIZATION_DENIED"
ERROR_REPLAY_MISMATCH = "REPLAY_MISMATCH"
ERROR_REPLAY_MISSING = "REPLAY_MISSING"


class ProxyConfig(BaseModel):
    scenario: str
    mode: Mode
    scenario_dir: Path
    upstream: str = ""
    auth_path: Path | None = None
    operator: str | None = None
    purpose: str | None = None


def create_app(
    config: ProxyConfig,
    *,
    upstream_transport: httpx.AsyncBaseTransport | None = None,
) -> Any:
    """构造代理 ASGI 应用。

    - record / backfill：启动前须校验 auth_path/operator/purpose 与授权清单；
      校验失败抛 ValueError。
    - replay：无需授权清单；任何情况下不得构造上游 HTTP 调用。
    - 错误响应：授权拒绝 403；回放失配/缺失 502 且带 ERROR_HEADER。
    """
    raise NotImplementedError("AXY-53 proxy.create_app")