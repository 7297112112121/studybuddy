"""跨属主共享策略(access policy):平台属主名下的 agent 以只读
(READ)共享给所有访问者;平台模型配置关联的凭据(属主=管理员)同样
以只读共享给所有访问者——用户侧会话创建引用该凭据,聊天运行时经框架
resolve_credential 解析原始密钥。属主清单与凭据引用清单均经注入的解析
器运行时反查(Next 内部端点,见 adapters/agent_owners 与
adapters/platform_credentials),自动跟随管理端配置增删,不做人工对齐。
策略不管理用户与共享记录(框架约定)。
"""

from collections.abc import Awaitable, Callable

from agentscope.app.access import (
    ResourceAccessPolicyBase,
    ResourceKind,
    ResourcePermission,
    ResourceRef,
)
from agentscope.app.storage import StorageBase


class PlatformAgentAccessPolicy(ResourceAccessPolicyBase):
    """平台属主 agent 与平台凭据只读共享策略。"""

    def __init__(
        self,
        resolve_owner_ids: Callable[[], Awaitable[list[str]]],
        resolve_credential_refs: Callable[
            [], Awaitable[list[tuple[str, str]]]
        ] | None = None,
    ) -> None:
        self._resolve_owner_ids = resolve_owner_ids
        # 平台凭据引用解析器(实现期接线):回 (owner_id, credential_id) 清单
        self._resolve_credential_refs = resolve_credential_refs

    async def list_accessible(
        self,
        viewer_id: str,
        kind: ResourceKind,
        storage: StorageBase,
    ) -> list[ResourceRef]:
        if kind == ResourceKind.CREDENTIAL:
            return await self._list_platform_credentials(viewer_id)
        if kind != ResourceKind.AGENT:
            return []
        refs: list[ResourceRef] = []
        for owner_id in await self._resolve_owner_ids():
            if owner_id == viewer_id:
                # 框架约定:跨属主引用不含 viewer 自有资源(合并侧自管)
                continue
            for record in await storage.list_agents(owner_id):
                refs.append(
                    ResourceRef(
                        kind=kind,
                        owner_id=owner_id,
                        resource_id=record.id,
                        permission=ResourcePermission.READ,
                    )
                )
        return refs

    async def _list_platform_credentials(
        self,
        viewer_id: str,
    ) -> list[ResourceRef]:
        """平台凭据引用清单 → 只读跨属主引用;解析器未接线时
        不放大可见性(空清单,同 kind 缺省臂)。"""
        if self._resolve_credential_refs is None:
            return []
        refs: list[ResourceRef] = []
        for owner_id, credential_id in await self._resolve_credential_refs():
            if owner_id == viewer_id:
                # 框架约定:跨属主引用不含 viewer 自有资源(合并侧自管)
                continue
            refs.append(
                ResourceRef(
                    kind=ResourceKind.CREDENTIAL,
                    owner_id=owner_id,
                    resource_id=credential_id,
                    permission=ResourcePermission.READ,
                )
            )
        return refs
