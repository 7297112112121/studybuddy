"""平台级角色启动装配(AXY-29):代码定义清单为唯一真源,服务启动时
阻塞式幂等装配——缺失的实例经框架存储创建,已存在的实例按名称对账接管
(内容不覆盖,管理员调优保留);装配执行中任何失败以具体明细阻塞启动
(D-06 裁决)。

属主语义(2026-12-11 裁决,二次修订):平台角色属主=根管理员;属主 id
直接读环境变量《平台级 agent 属主 id》(PLATFORM_AGENT_OWNER_ID,
命名建议待确认)——根管理员注册后由运维把其 id 配入环境变量;**变量
未配置或为空即降级跳过装配**留痕,服务照常启动(属主缺失是可预期场景,
装配执行失败才是异常,D-06 不变)。

查重语义(2026-12-11 裁决):装配先查属主名下 agent 记录 payload 的
名称,同名实例已存在即跳过、不重复创建,避免重启重复创建(BR-03)。

定义键↔存量实例按名称映射(盘点门二确认);框架存储 agent API 按属主
user_id 作用域,属主 id 由装配入口显式传入。
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

from agentscope.app.storage import AgentRecord, AgentData
from agentscope.app.storage import StorageBase

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class PlatformAgentDefinition:
    """单个平台级角色的代码定义:定义键为稳定锚点,名称承担与存量
    实例的映射(BR-04:接管不改变既有 agent id)。"""

    definition_key: str
    name: str
    system_prompt: str


# 代码定义清单(唯一真源,随版本发布生效):存量平台级角色仅「爱学伴
# 角色管家」(2026-12-11 裁决),接管即可;system_prompt 仅在实例缺失
# 需创建时生效(全新部署路径),接管路径不覆盖存量内容——初值为业务
# 数据,待提出者提供,接管上线前不阻塞。
PLATFORM_AGENT_DEFINITIONS: tuple[PlatformAgentDefinition, ...] = (
    PlatformAgentDefinition(
        definition_key="butler",
        name="爱学伴角色管家",
        system_prompt="",
    ),
)


@dataclass(frozen=True)
class AssemblyFailure:
    """单条装配失败明细:阻塞启动的报错必须逐条呈现(D-06)。"""

    definition_key: str
    stage: str  # reconcile(对账)/ create(创建)/ takeover(接管)
    reason: str


class AssemblyError(RuntimeError):
    """装配失败聚合异常:携带全部失败明细,启动失败时完整呈现。"""

    def __init__(self, failures: list[AssemblyFailure]) -> None:
        self.failures = failures
        detail = "; ".join(
            f"[{f.definition_key}] {f.stage}: {f.reason}" for f in failures
        )
        super().__init__(f"平台角色启动装配失败({len(failures)} 项):{detail}")


@dataclass(frozen=True)
class AssemblyReport:
    """装配结果留痕:applied=本次创建,skipped=对账接管(内容未动)。"""

    applied: tuple[str, ...]
    skipped: tuple[str, ...]


async def assemble_platform_agents(
    storage: StorageBase,
    owner_id: str,
) -> AssemblyReport:
    """启动装配入口(阻塞式):按定义清单对账属主名下平台角色——缺失
    则创建,已存在则接管跳过;对账失败(BR-04)或存储异常即抛
    AssemblyError,调用方(app.py 启动钩子)不得吞掉。

    步骤:定义清单冲突预检(定义键/名称唯一)→ 属主名下 agent 记录
    payload 名称对账(存量角色无定义接管即中止,BR-04)→ 逐条缺失
    创建/同名接管跳过 → 汇总报告。单条失败聚合不首错即断。"""
    failures: list[AssemblyFailure] = []

    # 预检:定义键与名称在清单内唯一(映射锚点歧义即中止)
    dup_keys = sorted(
        {d.definition_key for d in PLATFORM_AGENT_DEFINITIONS
         if [x.definition_key for x in PLATFORM_AGENT_DEFINITIONS]
         .count(d.definition_key) > 1},
    )
    dup_names = sorted(
        {d.name for d in PLATFORM_AGENT_DEFINITIONS
         if [x.name for x in PLATFORM_AGENT_DEFINITIONS].count(d.name) > 1},
    )
    if dup_keys or dup_names:
        detail = []
        if dup_keys:
            detail.append(f"定义键重复 {dup_keys}")
        if dup_names:
            detail.append(f"名称重复 {dup_names}")
        raise AssemblyError([
            AssemblyFailure("reconcile", "reconcile", "; ".join(detail)),
        ])

    defined_names = {d.name for d in PLATFORM_AGENT_DEFINITIONS}

    # 对账:属主名下 agent 记录 payload 名称;存储异常按逐定义聚合
    try:
        existing_records = await storage.list_agents(owner_id)
    except Exception as error:  # pylint: disable=broad-except
        raise AssemblyError([
            AssemblyFailure(d.definition_key, "reconcile", str(error))
            for d in PLATFORM_AGENT_DEFINITIONS
        ]) from None
    existing_by_name = {r.data.name: r for r in existing_records}

    # 存量角色无定义接管:BR-04 立即中止(先于任何写入,存量保留原样)
    untaken = sorted(set(existing_by_name) - defined_names)
    if untaken:
        raise AssemblyError([
            AssemblyFailure(
                "(存量)",
                "reconcile",
                f"存量平台角色无定义接管:{name}",
            )
            for name in untaken
        ])

    applied: list[str] = []
    skipped: list[str] = []
    for definition in PLATFORM_AGENT_DEFINITIONS:
        if definition.name in existing_by_name:
            # 同名实例已存在:接管跳过不覆盖,避免重启重复创建(BR-03)
            skipped.append(definition.definition_key)
            continue
        try:
            await storage.upsert_agent(
                owner_id,
                AgentRecord(
                    user_id=owner_id,
                    data=AgentData(
                        name=definition.name,
                        system_prompt=definition.system_prompt,
                    ),
                ),
            )
            applied.append(definition.definition_key)
        except Exception as error:  # pylint: disable=broad-except
            failures.append(
                AssemblyFailure(
                    definition.definition_key,
                    "create",
                    str(error),
                ),
            )

    if failures:
        raise AssemblyError(failures)

    logger.info(
        "平台角色启动装配完成:applied=%s skipped=%s",
        applied,
        skipped,
    )
    return AssemblyReport(applied=tuple(applied), skipped=tuple(skipped))


async def run_startup_assembly(
    storage: StorageBase,
    owner_id: str | None,
) -> AssemblyReport | None:
    """app.py 启动钩子(阻塞式):属主 id 为空(环境变量未配置)则
    降级跳过装配并留痕(返回 None,服务照常启动);有属主 id 则执行
    装配,装配失败 AssemblyError 原样上抛阻塞启动(D-06)。"""
    if owner_id is None or owner_id == "":
        logger.warning(
            "PLATFORM_AGENT_OWNER_ID 未配置,跳过平台角色启动装配(降级放行)",
        )
        return None
    return await assemble_platform_agents(storage, owner_id)
