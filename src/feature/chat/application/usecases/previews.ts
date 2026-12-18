/**
 * agent 消息预览聚合(读用例):逐可见 agent 取其最近会话的末条消息文本
 * 截断为预览,供用户端 agent 列表卡片摘要。预览属增强信息——单 agent
 * 读域失败跳过(空预览)不阻塞清单;无会话/无消息同样空预览。
 */
import { logger } from "@/config/logger";
import { listSessionMessages, listSessions } from "@/share/ai/agent-client";
import type { ChatMessageView } from "@/feature/chat/validation";

/** 预览截断长度(字符),超长加省略号。 */
const PREVIEW_MAX_CHARS = 60;
/** 消息取页条数:只需末条,取小页降低上游载荷。 */
const PREVIEW_MESSAGE_LIMIT = 5;

export type ChatAgentPreview = {
  agentId: string;
  preview: string;
  updatedAt: string;
};

/** 末条消息文本部件拼接;超长截断加省略号。 */
function previewOfLastMessage(messages: ChatMessageView[]): string {
  const last = messages.at(-1);
  if (last === undefined) return "";
  const text = last.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
  if (text.length <= PREVIEW_MAX_CHARS) return text;
  return `${text.slice(0, PREVIEW_MAX_CHARS)}…`;
}

export async function listAgentPreviews(
  agents: ReadonlyArray<{ id: string }>,
  cookie: string,
): Promise<ChatAgentPreview[]> {
  return Promise.all(
    agents.map(async (agent): Promise<ChatAgentPreview> => {
      try {
        const sessions = await listSessions(agent.id, cookie);
        // 最近会话按更新时间降序取首(上游排序契约不作依赖,就地排序)
        const recent = [...sessions].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        )[0];
        if (recent === undefined) {
          return { agentId: agent.id, preview: "", updatedAt: "" };
        }
        const messages = await listSessionMessages(
          agent.id,
          recent.id,
          cookie,
          { limit: PREVIEW_MESSAGE_LIMIT },
        );
        return {
          agentId: agent.id,
          preview: previewOfLastMessage(messages),
          updatedAt: recent.updatedAt,
        };
      } catch (error) {
        logger.warn(
          { err: error, agentId: agent.id },
          "agent 消息预览读取失败,跳过",
        );
        return { agentId: agent.id, preview: "", updatedAt: "" };
      }
    }),
  );
}
