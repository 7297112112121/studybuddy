"""鉴权资源半边：better-auth 会话校验（cookie → user id）。

供 api 层鉴权覆盖依赖消费（ADR-0039：`X-User-ID` 占位升级为真校验）；
传输经内网 client 通用形（next_client），本文件只持端点与载荷形知识，
不发 HTTP。取数失败（LOAD_FAILED）上抛由调用方分臂，会话无效返回 None。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_json

_SESSION_PATH = "/api/auth/get-session"


async def fetch_session_user_id(cookie: str) -> str | None:
    """GET /api/auth/get-session：有效会话返回 user id，无效返回 None。"""
    try:
        session: Any = await fetch_json(_SESSION_PATH, cookie, {})
    except InternalApiError:
        raise
    if not isinstance(session, dict):
        return None
    user = session.get("user")
    if not isinstance(user, dict):
        return None
    user_id = user.get("id")
    if isinstance(user_id, str) and user_id:
        return user_id
    return None
