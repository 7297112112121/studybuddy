/**
 * 平台级 agent 引导配置域读写服务(方法壳,业务实现待落地):配置
 * upsert 写入幂等;开头提示词执行挂会话创建链路——新建会话判定后装配
 * 开头提示词并触发对话,由管家产出主动引导开场;操作经 pino 留痕。
 */
import type { AdminAgentGuidanceInput } from "@/validation/admin";

/**
 * 设置指定平台级角色的引导配置;agent 存在性经管理端清单校验,未命中
 * 归一缺失(AI_AGENT_MISSING)。
 */
export async function setAgentGuidance(
  agentId: string,
  input: AdminAgentGuidanceInput,
  operatorId: string,
  cookie: string,
): Promise<void> {
  // TODO: adminListAgents 存在性校验 → upsert 写入(开关关闭时开头提示词
  // 置 null)→ 留痕
  throw new Error("TODO: 待实现");
}

/**
 * 新建会话时装配并执行开头提示词:读引导配置,未配置或开关未启用即
 * 静默跳过;启用时以开头提示词为首轮输入触发既有对话链路,管家回复
 * 即主动引导开场(方法壳,业务实现待落地)。
 */
export async function runOpeningPrompt(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<void> {
  // TODO: getAgentGuidance → 启用且开头提示词非空 → 复用触发端点以开头
  // 提示词为首轮输入触发;执行失败不阻断会话创建,留痕后返回
  throw new Error("TODO: 待实现");
}
