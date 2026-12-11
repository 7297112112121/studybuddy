"""extra_agent_tools 工厂：按租户组装工具集（组装归 tool，实现归各工具文件）。

框架每轮 chat 组装智能体时按 (user_id, agent_id, session_id) 回调；凭据
经 holder 活引用注入工具闭包（会话令牌透传裁决）。装配链：内部工具查
注册表、mcp 臂经官方 MCPClient 构造并展开为 ToolBase；http 类 stateless
即用即弃；stdio 类经最小实例缓存跨轮复用（设计小修正：框架无人 close，
即用即弃会每轮泄漏子进程）；未注册 key/连接失败/残留引用一律跳过并
留痕，不中断对话。
"""
import hashlib
import json
import logging
import os

from agentscope.mcp import MCPClient
from agentscope.mcp._config import HttpMCPConfig, StdioMCPConfig
from agentscope.tool import ToolBase

from adapters.credential_holder import holder_for
from adapters.next_client import InternalApiError
from adapters.tools import fetch_tool_assembly
from butler_outreach import BUTLER_NAME
from framework_storage import framework_storage
from tool.registry import GATE_QUERY, INTERNAL_TOOL_REGISTRY

logger = logging.getLogger(__name__)

_STATEFUL_CLIENTS: dict[str, tuple[str, MCPClient]] = {}


async def should_gate_butler(
    storage,
    agent_id: str,
    user_id: str,
) -> bool:
    """真话门控判定(BR-04/D-04):agent 为管家且属主名下无用户级角色 →
    True(仅装配查询类工具)。

    管家判定=平台属主(PLATFORM_AGENT_OWNER_ID,与装配机制同源)名下
    名单映射;user 判定=属主名下 agent 非空;属主 id 未配置即管家不
    存在于系统(装配降级同源语义),被装配 agent 不可能是管家 → 门开;
    存储异常按 fail-closed 处理(返回 True,宁缺毋滥,AC-4 优先)。"""
    owner_id = os.environ.get("PLATFORM_AGENT_OWNER_ID", "")
    if owner_id == "":
        return False
    try:
        owner_records = await storage.list_agents(owner_id)
        is_butler = any(
            record.id == agent_id and record.data.name == BUTLER_NAME
            for record in owner_records
        )
        if not is_butler:
            return False
        user_records = await storage.list_agents(user_id)
        return len(user_records) == 0
    except Exception:
        logger.warning("真话门控判定异常,按门关处理", exc_info=True)
        return True


async def assemble_tools(
    user_id: str, agent_id: str, session_id: str
) -> list[ToolBase]:
    """为当前租户组装工具列表：按 agent 已启用绑定装配（每轮直查不缓存）；
    管家在用户未创建伙伴期间按真话门控仅装配查询类工具（BR-04）。"""
    try:
        entries = await fetch_tool_assembly(agent_id)
    except InternalApiError:
        logger.warning(
            "工具装配清单取数失败，本轮按空工具组装 agent=%s", agent_id
        )
        return []

    # 真话门控(BR-04):管家门关时仅保留查询类;mcp 工具不经注册表,
    # 默认按个性化事务类处理(门关即不装配)
    gate_query_only = await should_gate_butler(
        framework_storage(), agent_id, user_id
    )

    tools: list[ToolBase] = []
    credential = holder_for(user_id)
    for entry in entries:
        try:
            if entry["kind"] == "internal":
                spec = INTERNAL_TOOL_REGISTRY.get(entry["key"])
                if spec is None:
                    logger.warning(
                        "内部工具 key 未注册，跳过 key=%s", entry["key"]
                    )
                    continue
                if gate_query_only and spec.gate != GATE_QUERY:
                    logger.info(
                        "真话门关,个性化事务工具不装配 key=%s", entry["key"]
                    )
                    continue
                tools.append(spec.factory(credential))
                continue
            if gate_query_only:
                logger.info(
                    "真话门关,mcp 工具不装配 name=%s", entry.get("name")
                )
                continue
            tools.extend(await _assemble_mcp(entry))
        except Exception:
            logger.warning(
                "工具装配失败跳过 kind=%s name=%s",
                entry.get("kind"),
                entry.get("name"),
                exc_info=True,
            )
    return tools


async def _assemble_mcp(entry: dict) -> list[ToolBase]:
    """mcp 臂：连接配置 → 官方 MCPClient → list_tools() 展开 ToolBase。

    http stateless 即用即弃；stdio 走最小实例缓存（stateful，跨轮复用）。
    """
    name = entry["name"]
    connection = entry["connectionConfig"]
    digest = hashlib.sha256(
        json.dumps(connection, sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()

    if connection["transport"] == "stdio":
        client = await _stateful_client(name, digest, connection)
    else:
        client = MCPClient(
            name=name,
            is_stateful=False,
            mcp_config=HttpMCPConfig(
                url=connection["url"],
                headers=connection.get("headers"),
            ),
        )
    credential_id = entry.get("credentialId")
    if credential_id is not None:
        await _credential_data(credential_id)
    return await client.list_tools()


def _mcp_config(connection: dict):
    """平台连接配置词汇 → 框架配置构件（stdio_mcp / http_mcp 判别映射）。"""
    if connection["transport"] == "stdio":
        return StdioMCPConfig(
            command=connection["command"],
            args=connection.get("args"),
            env=connection.get("env"),
        )
    return HttpMCPConfig(
        url=connection["url"],
        headers=connection.get("headers"),
    )


async def _stateful_client(name: str, digest: str, connection: dict) -> MCPClient:
    """stdio 最小实例缓存：同摘要跨轮复用；配置变更关闭旧实例重建。"""
    cached = _STATEFUL_CLIENTS.get(name)
    if cached is not None and cached[0] == digest:
        return cached[1]

    if cached is not None:
        try:
            await cached[1].close()
        except Exception:
            logger.warning(
                "旧 stdio 实例关闭失败 name=%s", name, exc_info=True
            )
    client = MCPClient(
        name=name,
        is_stateful=True,
        mcp_config=_mcp_config(connection),
    )
    await client.connect()
    _STATEFUL_CLIENTS[name] = (digest, client)
    return client


async def _credential_data(credential_id: str) -> dict:
    """凭据就地解析：平台凭据引用清单反查属主 → 框架存储取原始 payload。

    合并约定未定（遗留项：待真实 MCP 工具案例裁定，如 headers 模板占位），
    当前仅校验可达性，不参与连接配置。
    """
    from adapters.platform_credentials import fetch_platform_credential_refs

    refs = await fetch_platform_credential_refs()
    owner = next((o for o, c in refs if c == credential_id), None)
    record = (
        None
        if owner is None
        else await framework_storage().get_credential(owner, credential_id)
    )
    if record is None:
        raise LookupError(f"凭据不可达 credentialId={credential_id}")
    return record.data
