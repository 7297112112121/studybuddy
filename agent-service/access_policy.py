"""跨属主共享策略(access policy):平台属主名下的 agent 以只读
(READ)共享给所有访问者,凭据与知识库不共享;属主清单经注入的解析器
运行时反查(Next 内部端点,见 adapters/agent_owners),自动跟随管理员
增删,不做人工对齐。策略不管理用户与共享记录(框架约定)。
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
    """平台属主 agent 只读共享策略。"""

    def __init__(self, resolve_owner_ids: Callable[[], Awaitable[list[str]]]) -> None:
        self._resolve_owner_ids = resolve_owner_ids

    async def list_accessible(
        self,
        viewer_id: str,
        kind: ResourceKind,
        storage: StorageBase,
    ) -> list[ResourceRef]:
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
