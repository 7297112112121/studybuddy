"""服务装配一等文件：agentscope.app 服务运行时组装。

存储=AsyncSQLAlchemyStorage 独立库 studybuddy_agent（平台表归框架
Alembic）；总线=RedisMessageBus（ADR-0029,连接统一 REDIS_URL,与 Next
侧同源变量）；鉴权经 dependency_overrides 接 better-auth 会话校验，
Cookie 整条透传进凭据 holder（会话令牌透传裁决）。启动：uvicorn app:app。
"""

import logging
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit

from fastapi import Header, HTTPException, Request

from agentscope.app import create_app
from agentscope.app.deps import get_current_user_id as _framework_user_id
from agentscope.app.message_bus import RedisMessageBus
from agentscope.app.workspace_manager import LocalWorkspaceManager

from adapters.agent_owners import fetch_agent_owner_ids
from adapters.auth import fetch_session_user_id
from adapters.credential_holder import holder_for
from adapters.memory import fetch_agent_memory_enabled
from adapters.next_client import InternalApiError
from adapters.platform_credentials import fetch_platform_credential_refs
from endpoints.grading import grading_router
from events.calendar import CalendarEventBridgeMiddleware
from events.classroom import ClassroomEventBridgeMiddleware
from events.plan import PlanEventBridgeMiddleware
from events.quiz import QuizEventBridgeMiddleware
from memory.agent_memory import build_memory_middlewares, memory_router
from observability.middleware import ModelCallCaptureMiddleware
from observability.reporter import get_reporter
from runtime.access_policy import PlatformAgentAccessPolicy
from runtime.agent import StudyBuddyAgent
from runtime.tool_policy import BuiltinToolPolicyMiddleware
from runtime.storage import framework_storage
from tool.agent_tools import assemble_tools

STORAGE_URL = os.environ.get(
    "AGENT_STORAGE_URL",
    "postgresql+asyncpg://studybuddy:studybuddy@127.0.0.1:5432/studybuddy_agent",
)

WORKSPACE_DIR = os.environ.get(
    "AGENT_WORKSPACE_DIR",
    str(Path(__file__).resolve().parent / ".workspaces"),
)

# 事件总线连接(ADR-0029):统一 REDIS_URL,与 Next 侧同源变量;
# URL 形拆解为总线构造参数(缺省 localhost:6379)。
_REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
_redis_parts = urlsplit(_REDIS_URL)
REDIS_BUS = RedisMessageBus(
    host=_redis_parts.hostname or "localhost",
    port=_redis_parts.port or 6379,
    db=int(_redis_parts.path.lstrip("/") or 0),
    password=unquote(_redis_parts.password) if _redis_parts.password else None,
)

logger = logging.getLogger(__name__)


async def _domain_event_middlewares(
    user_id: str,
    agent_id: str,
    session_id: str,
) -> list:
    """域事件桥与长期记忆装配（AXY-57）：工厂实参形与框架对齐
    （(user_id, agent_id, session_id)，工厂作用域不含 bus——闭包取本文件
    模块级 REDIS_BUS, 与传入 create_app 的为同一实例）；会话标识随工厂写入
    凭据 holder, 供写工具审计留痕。记忆开关读取/中间件构造失败一律留痕
    降级（BR-08），不阻断对话。"""
    holder_for(user_id)["session_id"] = session_id
    middlewares = [
        CalendarEventBridgeMiddleware(REDIS_BUS, session_id),
        PlanEventBridgeMiddleware(REDIS_BUS, session_id),
        ClassroomEventBridgeMiddleware(REDIS_BUS, session_id),
        QuizEventBridgeMiddleware(REDIS_BUS, session_id),
    ]
    try:
        memory_enabled = await fetch_agent_memory_enabled(agent_id)
    except InternalApiError:
        logger.warning(
            "agent 记忆开关取数失败，按关闭处理 agent=%s", agent_id
        )
        memory_enabled = False
    except Exception:  # noqa: BLE001
        logger.warning(
            "agent 记忆开关处理异常，按关闭处理 agent=%s",
            agent_id,
            exc_info=True,
        )
        memory_enabled = False
    if memory_enabled:
        try:
            middlewares.extend(
                build_memory_middlewares(
                    user_id=user_id, agent_id=agent_id
                )
            )
        except Exception:  # noqa: BLE001
            logger.warning(
                "记忆中间件构造失败，跳过记忆能力 agent=%s",
                agent_id,
                exc_info=True,
            )
    return middlewares


async def _agent_middlewares(
    user_id: str,
    agent_id: str,
    session_id: str,
) -> list:
    """完整 agent 中间件装配：域事件桥/记忆工厂 + 内置工具策略。"""
    middlewares = await _domain_event_middlewares(
        user_id, agent_id, session_id
    )
    try:
        middlewares.append(
            ModelCallCaptureMiddleware(
                user_id=user_id,
                agent_id=agent_id,
                session_key=session_id,
                reporter=get_reporter(),
            )
        )
    except Exception:  # noqa: BLE001
        logger.warning(
            "模型调用采集中间件挂接失败，跳过采集 agent=%s",
            agent_id,
            exc_info=True,
        )
    middlewares.append(BuiltinToolPolicyMiddleware())
    return middlewares


app = create_app(
    storage=framework_storage(),
    message_bus=REDIS_BUS,
    workspace_manager=LocalWorkspaceManager(basedir=WORKSPACE_DIR),
    extra_agent_tools=assemble_tools,
    extra_agent_middlewares=_agent_middlewares,
    custom_agent_cls=StudyBuddyAgent,
    resource_access_policy=PlatformAgentAccessPolicy(
        fetch_agent_owner_ids,
        fetch_platform_credential_refs,
    ),
)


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
    holder_for(session_user_id)["user_id"] = session_user_id
    return session_user_id


app.dependency_overrides[_framework_user_id] = _authenticated_user_id

# 简答批改端点(AXY-46):轻量批改通道(create_app 返回 FastAPI 实例,
# 自定义路由挂载;鉴权经同一 dependency_overrides 会话校验)
app.include_router(grading_router)

# 账号记忆清除入口（AXY-57 预留，注销流程接入）
app.include_router(memory_router)
