/**
 * admin 域响应(出参)wire 契约单一真源:agent 管理视图只描述 wire
 * 现状,不复用请求侧界限;客户端响应复验引用同一 schema。
 */
import { z } from "zod";

export const adminAgentViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  systemPrompt: z.string(),
  createdAt: z.string(),
  editable: z.boolean(),
});

export type AdminAgentView = z.infer<typeof adminAgentViewSchema>;
