"""服务装配一等文件：agentscope.app 服务运行时组装。

存储=AsyncSQLAlchemyStorage 独立库 studybuddy_agent（平台表归框架
Alembic）；总线=RedisMessageBus（ADR-0041,连接统一 REDIS_URL,与 Next
侧同源变量）；鉴权经 dependency_overrides 接 better-auth 会话校验，
Cookie 整条透传进凭据 holder（会话令牌透传裁决）。启动：uvicorn app:app。
"""

import asyncio
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit

from fastapi import Header, HTTPException, Request

from agentscope.app import create_app
from agentscope.app.deps import get_current_user_id as _framework_user_id
from agentscope.app.message_bus import RedisMessageBus
from agentscope.app.workspace_manager import LocalWorkspaceManager

from access_policy import PlatformAgentAccessPolicy
from adapters.agent_owners import fetch_agent_owner_ids
from adapters.auth import fetch_session_user_id
from adapters.credential_holder import holder_for
from adapters.next_client import InternalApiError
from adapters.platform_credentials import fetch_platform_credential_refs
from agent_assembly import run_startup_assembly
from butler_outreach import register_butler_outreach
from framework_storage import framework_storage
from tool.agent_tools import assemble_tools

STORAGE_URL = os.environ.get(
    "AGENT_STORAGE_URL",
    "postgresql+asyncpg://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_agent",
)

WORKSPACE_DIR = os.environ.get(
    "AGENT_WORKSPACE_DIR",
    str(Path(__file__).resolve().parent / ".workspaces"),
)

# 平台级 agent 属主 id(根管理员注册后配入;未配置则启动装配降级跳过)。
PLATFORM_AGENT_OWNER_ID = os.environ.get("PLATFORM_AGENT_OWNER_ID", "")

# 事件总线连接(ADR-0041):统一 REDIS_URL,与 Next 侧同源变量;
# URL 形拆解为总线构造参数(缺省 localhost:6379)。
_REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
_redis_parts = urlsplit(_REDIS_URL)
REDIS_BUS = RedisMessageBus(
    host=_redis_parts.hostname or "localhost",
    port=_redis_parts.port or 6379,
    db=int(_redis_parts.path.lstrip("/") or 0),
    password=unquote(_redis_parts.password) if _redis_parts.password else None,
)

app = create_app(
    storage=framework_storage(),
    message_bus=REDIS_BUS,
    workspace_manager=LocalWorkspaceManager(basedir=WORKSPACE_DIR),
    extra_agent_tools=assemble_tools,
    resource_access_policy=PlatformAgentAccessPolicy(
        fetch_agent_owner_ids,
        fetch_platform_credential_refs,
    ),
)

# 管家触达内网端点(AXY-30):state/deliver,服务级令牌守卫。
register_butler_outreach(
    app,
    bus=REDIS_BUS,
    storage=framework_storage(),
    owner_id=PLATFORM_AGENT_OWNER_ID,
)


async def _startup_assembly() -> None:
    """启动装配接线(AXY-29):属主 id 读 PLATFORM_AGENT_OWNER_ID——
    未配置即降级跳过装配并留痕,服务照常启动;已配置则装配,装配失败
    阻塞启动(D-06)。降级/成功留痕内化 run_startup_assembly 与
    assemble_platform_agents。"""
    await run_startup_assembly(
        framework_storage(),
        PLATFORM_AGENT_OWNER_ID or None,
    )


# uvicorn app:app 导入期阻塞执行:装配完成(或降级放行)才进入服务监听。
asyncio.run(_startup_assembly())


async def _authenticated_user_id(
    request: Request,
    x_user_id: str = Header(default=""),
    cookie: str | None = Header(default=None),
) -> str:
    """better-auth 会话校验替代 X-User-ID 裸信任（官方生产警告落点）：
    Cookie 校验通过才放行，同时整条透传写入凭据 holder 供工具回调；
    /health 为探针端点保留框架占位语义（不做会话校验）。"""
    if request.url.path == "/health":
        return x_user_id
    if not cookie:
        raise HTTPException(status_code=401, detail="UNAUTHORIZED")
    try:
        session_user_id = await fetch_session_user_id(cookie)
    except InternalApiError:
        raise HTTPException(status_code=503, detail="LOAD_FAILED") from None
    if session_user_id is None or (x_user_id and x_user_id != session_user_id):
        raise HTTPException(status_code=401, detail="UNAUTHORIZED")
    holder_for(session_user_id)["cookie"] = cookie
    return session_user_id


app.dependency_overrides[_framework_user_id] = _authenticated_user_id
