/**
 * admin 域响应(出参)wire 契约单一真源:agent 管理视图(含框架配置
 * chatConfig 三组)只描述 wire 现状,不复用请求侧界限;客户端响应复验
 * 引用同一 schema。chatConfig 必填(python 半边 adminListAgents 已透出)。
 */
import { z } from "zod";

export const agentContextConfigSchema = z.object({
  triggerRatio: z.number(),
  reserveRatio: z.number(),
  contextBufferRatio: z.number(),
  compressionPrompt: z.string(),
  summaryTemplate: z.string(),
  summarySchema: z.record(z.string(), z.unknown()),
  toolResultLimit: z.number().int(),
  compressionFallbackToTruncation: z.boolean(),
  compressionToolEnabled: z.boolean(),
  maxImageNum: z.number().int().min(0),
});

export type AgentContextConfigView = z.infer<typeof agentContextConfigSchema>;

export const agentReactConfigSchema = z.object({
  maxIters: z.number().int(),
  structuredOutputGraceIters: z.number().int(),
  stopOnReject: z.boolean(),
  interruptionMessage: z.string(),
  interruptionRaiseCancelledError: z.boolean(),
});

export type AgentReactConfigView = z.infer<typeof agentReactConfigSchema>;

export const agentInviteConfigSchema = z.object({
  invitable: z.boolean(),
  inviteDescription: z.string().nullable(),
});

export type AgentInviteConfigView = z.infer<typeof agentInviteConfigSchema>;

export const agentChatConfigSchema = z.object({
  contextConfig: agentContextConfigSchema,
  reactConfig: agentReactConfigSchema,
  inviteConfig: agentInviteConfigSchema,
});

export type AgentChatConfigView = z.infer<typeof agentChatConfigSchema>;

export const adminAgentViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  systemPrompt: z.string(),
  createdAt: z.string(),
  editable: z.boolean(),
  chatConfig: agentChatConfigSchema,
});

export type AdminAgentView = z.infer<typeof adminAgentViewSchema>;
