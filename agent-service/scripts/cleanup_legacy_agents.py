"""存量一次性清理脚本(AXY-31,BR-8/EV-04):移除用户自建 agent 与管家
本体,为「agent 集中管理」切换铺底。

清理判据:
- 非管理员属主名下的全部 agent(框架存储删除,单事务原子级联会话/
  定时/团队引用,TR-01 已核实);
- 管理员属主名下名为《爱学伴角色管家》的 agent(D-05:管家概念整体
  退役,本体随清理一并删除)。

发布状态补行(plan 7.3 第 1 步)在本脚本中跳过:现存唯一管理员名下
agent 即管家本体(随清理删除),补行无对象;上线核对项改为「切换后
已发布清单为空,管理员经面板新建」。

用法(dry-run 先行,执行前快照,proposal 10.2):
    uv run python -m scripts.cleanup_legacy_agents            # dry-run,只出清单
    uv run python -m scripts.cleanup_legacy_agents --execute  # 实际删除

fail-closed:管理员清单为空或取数失败即拒绝执行,防止误删全部。
"""

from __future__ import annotations

import argparse
import asyncio
import logging

from adapters.agent_owners import fetch_agent_owner_ids, InternalApiError
from runtime.storage import framework_storage

logger = logging.getLogger(__name__)

# 管家定义名(AXY-31 退役时业务数据快照;原真源 butler_outreach.py 已退役)
BUTLER_NAME = "爱学伴角色管家"


def plan_cleanup(
    agents_by_owner: dict[str, list[dict]],
    admin_owner_ids: list[str],
) -> list[dict]:
    """纯函数:给定各属主 agent 摘要与管理员清单,产出待删除条目。

    摘要形:{"owner_id", "agent_id", "name"};删除判据见模块 docstring。
    """
    admin_set = set(admin_owner_ids)
    targets: list[dict] = []
    for owner_id, agents in agents_by_owner.items():
        for agent in agents:
            if owner_id not in admin_set:
                targets.append(agent)
            elif agent["name"] == BUTLER_NAME:
                targets.append(agent)
    return targets


async def collect_agents_by_owner(
    storage,
    owner_ids: list[str],
) -> dict[str, list[dict]]:
    """枚举全部 agent 摘要(按属主分组):全量属主清单经 agent 表直查
    (框架存储 list_agents 为属主作用域,无全局枚举端点);读取面只读,
    删除面仍走 storage.delete_agent 保留框架级联语义(TR-01)。"""
    from sqlalchemy import select

    from agentscope.app.storage._sql._tables import AgentRow

    async with storage._session() as sess:  # noqa: SLF001 一次性运维脚本
        rows = (
            await sess.execute(
                select(AgentRow.user_id, AgentRow.id, AgentRow.data)
            )
        ).all()
    by_owner: dict[str, list[dict]] = {}
    for user_id, agent_id, data in rows:
        by_owner.setdefault(user_id, []).append(
            {
                "owner_id": user_id,
                "agent_id": agent_id,
                "name": (data or {}).get("name", ""),
            }
        )
    _ = owner_ids
    return by_owner


async def run_cleanup(storage, *, execute: bool) -> list[dict]:
    """主流程:存储入异步上下文 → 取管理员清单(fail-closed)→ 枚举 →
    判定 → dry-run 打印或执行删除;返回待删除条目。"""
    async with storage:
        try:
            admin_owner_ids = await fetch_agent_owner_ids()
        except InternalApiError:
            logger.error("管理员清单取数失败,拒绝执行(fail-closed)")
            raise
        if not admin_owner_ids:
            logger.error("管理员清单为空,拒绝执行(fail-closed)")
            raise RuntimeError("管理员清单为空,拒绝执行存量清理")

        agents_by_owner = await collect_agents_by_owner(
            storage, admin_owner_ids
        )
        targets = plan_cleanup(agents_by_owner, admin_owner_ids)

        for target in targets:
            logger.info(
                "待删除 owner=%s agent=%s name=%s",
                target["owner_id"],
                target["agent_id"],
                target["name"],
            )
        if not execute:
            logger.info("dry-run:共 %d 条待删除,未执行", len(targets))
            return targets

        deleted = 0
        for target in targets:
            ok = await storage.delete_agent(
                target["owner_id"], target["agent_id"]
            )
            deleted += 1 if ok else 0
            logger.info(
                "删除 owner=%s agent=%s result=%s",
                target["owner_id"],
                target["agent_id"],
                ok,
            )
        logger.info(
            "存量清理完成:共 %d 条,实际删除 %d 条", len(targets), deleted
        )
        return targets


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="AXY-31 存量一次性清理")
    parser.add_argument(
        "--execute",
        action="store_true",
        help="实际执行删除;缺省为 dry-run 只出清单",
    )
    args = parser.parse_args()
    asyncio.run(run_cleanup(framework_storage(), execute=args.execute))


if __name__ == "__main__":
    main()
