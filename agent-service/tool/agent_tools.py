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

from agentscope.mcp import MCPClient
from agentscope.mcp._config import HttpMCPConfig, StdioMCPConfig
from agentscope.tool import ToolBase

from adapters.credential_holder import holder_for
from adapters.next_client import InternalApiError
from adapters.tools import fetch_tool_assembly
from framework_storage import framework_storage
from tool.registry import INTERNAL_TOOL_REGISTRY

logger = logging.getLogger(__name__)

_STATEFUL_CLIENTS: dict[str, tuple[str, MCPClient]] = {}


async def assemble_tools(
    user_id: str, agent_id: str, session_id: str
) -> list[ToolBase]:
    """为当前租户组装工具列表：按 agent 已启用绑定装配（每轮直查不缓存）。"""
    try:
        entries = await fetch_tool_assembly(agent_id)
    except InternalApiError:
        logger.warning(
            "工具装配清单取数失败，本轮按空工具组装 agent=%s", agent_id
        )
        return []

    tools: list[ToolBase] = []
    credential = holder_for(user_id)
    refs: dict[str, str] = {}
    refs_loaded = False
    for entry in entries:
        try:
            if entry["kind"] == "internal":
                spec = INTERNAL_TOOL_REGISTRY.get(entry["key"])
                if spec is None:
                    logger.warning(
                        "内部工具 key 未注册，跳过 key=%s", entry["key"]
                    )
                    continue
                if not spec.requires_credential:
                    tools.append(spec.factory(credential))
                    continue
                if not refs_loaded:
                    loaded = await _load_platform_refs()
                    refs_loaded = True
                    if loaded is not None:
                        refs = loaded
                credential_id = entry.get("credentialId")
                api_key = ""
                if isinstance(credential_id, str) and credential_id != "":
                    owner = refs.get(credential_id)
                    if owner is not None:
                        api_key = await _read_tool_api_key(
                            owner, credential_id
                        )
                tools.append(
                    spec.factory(
                        {
                            **credential,
                            "agent_id": agent_id,
                            "tool_api_key": api_key,
                        }
                    )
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


async def _load_platform_refs() -> dict[str, str] | None:
    """平台凭据引用清单反查(credentialId → ownerId);失败按未配置降级。"""
    from adapters.platform_credentials import fetch_platform_credential_refs

    try:
        pairs = await fetch_platform_credential_refs()
    except InternalApiError:
        logger.warning(
            "平台凭据引用清单取数失败，联网搜索密钥按未配置降级"
        )
        return None
    return {credential_id: owner_id for owner_id, credential_id in pairs}


async def _read_tool_api_key(owner: str, credential_id: str) -> str:
    """框架凭据存储读取工具密钥(api_key);缺失/异常降级为空串。"""
    try:
        record = await framework_storage().get_credential(
            owner, credential_id
        )
    except Exception:
        logger.warning(
            "工具凭据解析失败 credential_id=%s",
            credential_id,
            exc_info=True,
        )
        return ""
    if record is None:
        return ""
    data = getattr(record, "data", None)
    if not isinstance(data, dict):
        return ""
    api_key = data.get("api_key")
    return api_key if isinstance(api_key, str) else ""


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
