/**
 * python agent-service 内网访问端(浏览器→Next→python 的 Next 半边):
 * 触发聊天、列 agent/会话与订阅会话事件流。会话凭据由调用方注入
 * (Cookie 头透传),本层不自持身份;传输异常原样上抛交统一接口契约
 * 切面归一,python 端 404 的缺失语义折算为 AI 域契约码。
 */
import { z } from "zod";

import { AI_ERROR, type AiErrorCode } from "@/share/ai/error";
import {
  ASK_USER_PART,
  ASK_USER_TOOL_NAME,
  askUserMetadataSchema,
  askUserParamsSchema,
  formatAskUserOutput,
  validateAskUserAnswers,
  type AskUserAnswers,
  type AskUserQuestion,
} from "@/share/ai/ask-user";
import {
  DISPATCH_ERROR,
  type DispatchErrorCode,
} from "@/feature/dispatch/error";
import { ApiError } from "@/config/error";
import type {
  AdminAgentCreateInput,
  AdminAgentView,
  AgentChatConfigView,
} from "@/feature/admin/validation";
import {
  CHAT_ATTACHMENT_MSG_NAME,
  CHAT_HISTORY_DEFAULT,
  CHAT_HISTORY_MAX,
  chatMsgAttachmentMetasSchema,
  type ChatMessageView,
  type ChatResolvedAttachment,
} from "@/feature/chat/validation";

/** 列 agent:GET /agent/ 响应的消费面(零镜像,只取标识/名称/创建时刻;
    agent 名与展示元数据在 data 嵌套,顶层 id 为资源记录 id,即会话与
    触发端点认定的 agent_id)。 */
const listAgentsSchema = z.object({
  agents: z.array(
    z.object({
      id: z.string(),
      created_at: z.string(),
      data: z.object({ name: z.string() }),
    }),
  ),
});

/** 列会话:GET /sessions/ 响应的消费面(会话视图裁剪为摘要)。 */
const listSessionsSchema = z.object({
  sessions: z.array(
    z.object({
      session: z.object({
        id: z.string(),
        config: z.object({ name: z.string().nullable() }),
        updated_at: z.string(),
      }),
      is_running: z.boolean(),
    }),
  ),
});

/** 触发响应:fire-and-forget 三元组(状态、会话、队列项)。 */
const chatTriggerSchema = z.object({
  status: z.enum(["queued", "started"]),
  session_id: z.string(),
  queue_item_id: z.string().nullable(),
});

/** 消息列表响应的重放消费面:事件流订阅只需持久化重放位点(首轮无
    checkpoint 时为 null,订阅不传 after 即全量重放——空缓冲无残帧)。 */
const sessionCursorSchema = z.object({
  event_cursor: z.string().nullable(),
});

/** 会话历史消息消费面(python Msg 的裁剪形):标识、角色、消息名与内容
    块(text 与 AskUser 重建所需的 tool_call/tool_result 块),元数据保留
    附件元与稍后作答答案(askUserLaterAnswer);时间与用量的其余元数据
    不进消费面。 */
const sessionMessagesSchema = z.object({
  messages: z.array(
    z.object({
      id: z.string(),
      role: z.enum(["user", "assistant", "system"]),
      name: z.string().optional(),
      // 框架 Msg.created_at(AXY-30 补投核对的时间锚,老载荷无此字段容缺)
      created_at: z.string().optional(),
      content: z.array(
        z.object({
          type: z.string(),
          text: z.string().optional(),
          id: z.string().optional(),
          name: z.string().optional(),
          input: z.string().optional(),
          state: z.string().optional(),
          output: z.unknown().optional(),
          metadata: z.unknown().optional(),
        }),
      ),
      metadata: z.unknown().optional(),
    }),
  ),
});

type SessionMessage = z.infer<typeof sessionMessagesSchema>["messages"][number];

/** 稍后作答写入主 user 消息 metadata 的键。 */
const ASK_USER_LATER_KEY = "askUserLaterAnswer";

const askUserLaterAnswerSchema = z.object({
  replyId: z.string().min(1),
  toolCallId: z.string().min(1),
  answers: z.array(
    z.object({
      question: z.string(),
      selected: z.array(z.string()),
      other: z.string().nullable(),
    }),
  ),
});

/** SessionAskUserState 的内部可写形(重建过程中按消息顺序更新)。 */
type MutableAskUserState = {
  toolCallId: string;
  replyId: string;
  questions: AskUserQuestion[];
  status: "pending" | "answered" | "deferred";
  answers: AskUserAnswers | null;
};

/** 由持久化消息重建会话内 AskUser 状态(D-06):assistant 消息的 AskUser
 *  tool_call/tool_result 判 pending/answered/deferred;后续 user 消息
 *  metadata.askUserLaterAnswer 覆盖为 answered。 */
function deriveAskUserStates(
  messages: SessionMessage[],
): MutableAskUserState[] {
  const states: MutableAskUserState[] = [];
  for (const message of messages) {
    if (message.role === "assistant") {
      const toolCalls = message.content.filter(
        (block) =>
          block.type === "tool_call" &&
          block.name === ASK_USER_TOOL_NAME &&
          block.id !== undefined &&
          block.input !== undefined,
      );
      for (const call of toolCalls) {
        let input: unknown;
        try {
          input = JSON.parse(call.input ?? "");
        } catch {
          continue;
        }
        const params = askUserParamsSchema.safeParse(input);
        if (!params.success || call.id === undefined) continue;
        const result = message.content.find(
          (block) =>
            block.type === "tool_result" &&
            block.name === ASK_USER_TOOL_NAME &&
            block.id === call.id,
        );
        if (result === undefined) {
          states.push({
            toolCallId: call.id,
            replyId: message.id,
            questions: params.data.questions,
            status: "pending",
            answers: null,
          });
          continue;
        }
        if (result.state === "success") {
          const metadata = askUserMetadataSchema.safeParse(result.metadata);
          if (!metadata.success) continue;
          const validated = validateAskUserAnswers(
            params.data.questions,
            metadata.data.answers,
          );
          if (!validated.ok) continue;
          states.push({
            toolCallId: call.id,
            replyId: message.id,
            questions: params.data.questions,
            status: "answered",
            answers: validated.answers,
          });
          continue;
        }
        if (result.state === "interrupted") {
          states.push({
            toolCallId: call.id,
            replyId: message.id,
            questions: params.data.questions,
            status: "deferred",
            answers: null,
          });
        }
      }
    }
    if (message.role === "user") {
      const later = askUserLaterAnswerSchema.safeParse(
        (message.metadata as Record<string, unknown> | undefined)?.[
          ASK_USER_LATER_KEY
        ],
      );
      if (!later.success) continue;
      const target = states.find(
        (state) =>
          state.toolCallId === later.data.toolCallId &&
          state.replyId === later.data.replyId &&
          state.status === "deferred",
      );
      if (target === undefined) continue;
      const validated = validateAskUserAnswers(
        target.questions,
        later.data.answers,
      );
      if (!validated.ok) continue;
      target.status = "answered";
      target.answers = validated.answers;
    }
  }
  return states;
}

/** 读会话完整消息页(AskUser 重建/端点校验共用)。 */
async function fetchSessionMessages(
  agentId: string,
  sessionId: string,
  cookie: string,
  limit: number,
): Promise<SessionMessage[]> {
  const payload = sessionMessagesSchema.parse(
    await agentFetchJson(
      `/sessions/${encodeURIComponent(sessionId)}/messages?agent_id=${encodeURIComponent(agentId)}&limit=${limit}`,
      cookie,
      AI_ERROR.SESSION_MISSING,
    ),
  );
  return payload.messages;
}

/** 框架配置载荷的消费面(GET /agent/ 的 data.chat_config,snake_case
    wire 现状,零镜像):复验后经 chatConfigFromWire 映射为 camelCase 视图。 */
const adminAgentChatConfigWireSchema = z.object({
  context_config: z.object({
    trigger_ratio: z.number(),
    reserve_ratio: z.number(),
    context_buffer_ratio: z.number(),
    compression_prompt: z.string(),
    summary_template: z.string(),
    summary_schema: z.record(z.string(), z.unknown()),
    tool_result_limit: z.number(),
    compression_fallback_to_truncation: z.boolean(),
    compression_tool_enabled: z.boolean(),
    max_image_num: z.number(),
  }),
  react_config: z.object({
    max_iters: z.number(),
    structured_output_grace_iters: z.number(),
    stop_on_reject: z.boolean(),
    interruption_message: z.string(),
    interruption_raise_cancelled_error: z.boolean(),
  }),
  invite_config: z.object({
    invitable: z.boolean(),
    invite_description: z.string().nullable(),
  }),
});

/** admin 消费面:agent 管理记录(标识、名称、系统提示词、框架配置、创建
    时刻与可编辑标志,标志供管理页区分跨属主只读项)。 */
const adminAgentRecordSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  editable: z.boolean(),
  data: z.object({
    name: z.string(),
    system_prompt: z.string(),
    chat_config: adminAgentChatConfigWireSchema,
  }),
});

const adminListAgentsSchema = z.object({
  agents: z.array(adminAgentRecordSchema),
});

/** admin 消费面:创建回执(框架回资源 id)。 */
const adminAgentCreatedSchema = z.object({ agent_id: z.string() });

/** 框架 schedule 创建回执与清单 wire 消费面(公开 schema 裁剪;记录
    序列化:enabled 嵌于 data 载荷内,顶层为 id/agent_id 等元字段)。 */
const adminScheduleCreatedSchema = z.object({ schedule_id: z.string() });
const adminScheduleListSchema = z.object({
  schedules: z.array(
    z.object({
      id: z.string(),
      agent_id: z.string(),
      data: z.object({ enabled: z.boolean(), name: z.string() }),
    }),
  ),
});

/** snake_case 载荷 → camelCase 视图(机械映射,键名转换无业务逻辑)。 */
function chatConfigFromWire(
  wire: z.infer<typeof adminAgentChatConfigWireSchema>,
): AgentChatConfigView {
  return {
    contextConfig: {
      triggerRatio: wire.context_config.trigger_ratio,
      reserveRatio: wire.context_config.reserve_ratio,
      contextBufferRatio: wire.context_config.context_buffer_ratio,
      compressionPrompt: wire.context_config.compression_prompt,
      summaryTemplate: wire.context_config.summary_template,
      summarySchema: wire.context_config.summary_schema,
      toolResultLimit: wire.context_config.tool_result_limit,
      compressionFallbackToTruncation:
        wire.context_config.compression_fallback_to_truncation,
      compressionToolEnabled: wire.context_config.compression_tool_enabled,
      maxImageNum: wire.context_config.max_image_num,
    },
    reactConfig: {
      maxIters: wire.react_config.max_iters,
      structuredOutputGraceIters:
        wire.react_config.structured_output_grace_iters,
      stopOnReject: wire.react_config.stop_on_reject,
      interruptionMessage: wire.react_config.interruption_message,
      interruptionRaiseCancelledError:
        wire.react_config.interruption_raise_cancelled_error,
    },
    inviteConfig: {
      invitable: wire.invite_config.invitable,
      inviteDescription: wire.invite_config.invite_description,
    },
  };
}

/** camelCase 视图 → snake_case 提交载荷(机械映射)。 */
function chatConfigToWire(view: AgentChatConfigView) {
  return {
    context_config: {
      trigger_ratio: view.contextConfig.triggerRatio,
      reserve_ratio: view.contextConfig.reserveRatio,
      context_buffer_ratio: view.contextConfig.contextBufferRatio,
      compression_prompt: view.contextConfig.compressionPrompt,
      summary_template: view.contextConfig.summaryTemplate,
      summary_schema: view.contextConfig.summarySchema,
      tool_result_limit: view.contextConfig.toolResultLimit,
      compression_fallback_to_truncation:
        view.contextConfig.compressionFallbackToTruncation,
      compression_tool_enabled: view.contextConfig.compressionToolEnabled,
      max_image_num: view.contextConfig.maxImageNum,
    },
    react_config: {
      max_iters: view.reactConfig.maxIters,
      structured_output_grace_iters:
        view.reactConfig.structuredOutputGraceIters,
      stop_on_reject: view.reactConfig.stopOnReject,
      interruption_message: view.reactConfig.interruptionMessage,
      interruption_raise_cancelled_error:
        view.reactConfig.interruptionRaiseCancelledError,
    },
    invite_config: {
      invitable: view.inviteConfig.invitable,
      invite_description: view.inviteConfig.inviteDescription,
    },
  };
}

export type AgentSummary = { id: string; name: string; createdAt: string };

export type ChatSessionSummary = {
  id: string;
  name: string | null;
  isRunning: boolean;
  updatedAt: string;
};

export type ChatTrigger = {
  status: z.infer<typeof chatTriggerSchema>["status"];
  sessionId: string;
  queueItemId: string | null;
};

export type AdminAgentSummary = AdminAgentView;

export type AdminAgentWriteInput = {
  name?: string;
  systemPrompt?: string;
  chatConfig?: AgentChatConfigView;
};

export async function listAgents(cookie: string): Promise<AgentSummary[]> {
  const payload = listAgentsSchema.parse(
    await agentFetchJson("/agent/", cookie, AI_ERROR.AGENT_MISSING),
  );
  return payload.agents.map((agent) => ({
    id: agent.id,
    name: agent.data.name,
    createdAt: agent.created_at,
  }));
}

export async function listSessions(
  agentId: string,
  cookie: string,
): Promise<ChatSessionSummary[]> {
  const payload = listSessionsSchema.parse(
    await agentFetchJson(
      `/sessions/?agent_id=${encodeURIComponent(agentId)}`,
      cookie,
      AI_ERROR.AGENT_MISSING,
    ),
  );
  return payload.sessions.map((view) => ({
    id: view.session.id,
    name: view.session.config.name,
    isRunning: view.is_running,
    updatedAt: view.session.updated_at,
  }));
}

export async function triggerChat(
  input: {
    agentId: string;
    sessionId: string;
    text: string;
    senderName: string;
    attachments: ChatResolvedAttachment[];
    /** 稍后作答的 AskUser 答案(AXY-67):随主 user 消息 metadata 持久化。 */
    deferredAskUserAnswer?: {
      replyId: string;
      toolCallId: string;
      answers: AskUserAnswers;
    };
  },
  cookie: string,
): Promise<ChatTrigger> {
  const payload = chatTriggerSchema.parse(
    await agentFetchJson("/chat/", cookie, AI_ERROR.SESSION_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        agent_id: input.agentId,
        session_id: input.sessionId,
        client_builtin_tools: [ASK_USER_TOOL_NAME],
        // 主消息在前,附件消息随后逐条排列(框架逐条保序入 memory 与
        // 持久化);附件元数据随主消息元数据落库,供历史重放还原,
        // 稍后作答答案随 metadata 持久化供刷新重建已作答
        input: [
          {
            name: input.senderName,
            role: "user",
            content: [{ type: "text", text: input.text }],
            metadata: {
              attachments: input.attachments.map(
                ({ filename, mediaType, status }) => ({
                  filename,
                  mediaType,
                  status,
                }),
              ),
              ...(input.deferredAskUserAnswer === undefined
                ? {}
                : {
                    [ASK_USER_LATER_KEY]: input.deferredAskUserAnswer,
                  }),
            },
          },
          ...input.attachments.map((attachment) => ({
            name: CHAT_ATTACHMENT_MSG_NAME,
            role: "user",
            content: [{ type: "text", text: attachmentMsgText(attachment) }],
          })),
        ],
      }),
    }),
  );
  return {
    status: payload.status,
    sessionId: payload.session_id,
    queueItemId: payload.queue_item_id,
  };
}

/** 附件消息文本:可引用附件带内容,失败附件仅标记身份(模型侧身份靠
    文本标记,框架部分 formatter 不传消息名)。 */
function attachmentMsgText(attachment: ChatResolvedAttachment): string {
  if (attachment.status === "ok" && attachment.text) {
    return `【附件】${attachment.filename}\n${attachment.text}`;
  }
  return `【附件·无法读取】${attachment.filename}`;
}

/** 会话内 AskUser 提问状态(历史重建/端点校验共用视图)。 */
export type SessionAskUserState = {
  toolCallId: string;
  replyId: string;
  questions: AskUserQuestion[];
  status: "pending" | "answered" | "deferred";
  answers: AskUserAnswers | null;
};

/** 框架会话运行状态(GET /sessions/{id}/status)。 */
export const SESSION_STATUSES = [
  "running",
  "idle",
  "awaiting_permission",
  "awaiting_external_result",
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

/**
 * AskUser 活跃答案回传(D-03):POST /chat/ 提交 ExternalExecutionResultEvent
 * (ToolResultBlock name=AskUser、state=success、metadata=AskUserMetadata、
 * output=formatAskUserOutput)。骨架占位,实现归实现波次。
 */
export async function resumeChatWithAskUserAnswer(
  input: {
    agentId: string;
    sessionId: string;
    replyId: string;
    toolCallId: string;
    answers: AskUserAnswers;
  },
  cookie: string,
): Promise<void> {
  chatTriggerSchema.parse(
    await agentFetchJson("/chat/", cookie, AI_ERROR.SESSION_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        agent_id: input.agentId,
        session_id: input.sessionId,
        client_builtin_tools: [ASK_USER_TOOL_NAME],
        input: {
          type: "EXTERNAL_EXECUTION_RESULT",
          reply_id: input.replyId,
          execution_results: [
            {
              type: "tool_result",
              id: input.toolCallId,
              name: ASK_USER_TOOL_NAME,
              output: formatAskUserOutput(input.answers),
              state: "success",
              metadata: { answers: input.answers },
            },
          ],
        },
      }),
    }),
  );
}

/**
 * 中断挂起会话(D-04):POST /sessions/{id}/interrupt,202 受理;404 归
 * SESSION_MISSING。
 */
export async function interruptSession(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<void> {
  const response = await fetch(
    `${AGENT_SERVICE_URL}/sessions/${encodeURIComponent(sessionId)}/interrupt?agent_id=${encodeURIComponent(agentId)}`,
    { method: "POST", headers: { cookie } },
  );
  if (response.status === 404) {
    throw new ApiError(AI_ERROR.SESSION_MISSING);
  }
  if (!response.ok) {
    throw new Error(`agent-service 中断响应状态 ${response.status}`);
  }
}

const sessionStatusSchema = z.object({
  session_id: z.string(),
  status: z.enum(SESSION_STATUSES),
});

/** 读取会话运行状态(GET /sessions/{id}/status)。 */
export async function getSessionStatus(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<SessionStatus> {
  const payload = sessionStatusSchema.parse(
    await agentFetchJson(
      `/sessions/${encodeURIComponent(sessionId)}/status?agent_id=${encodeURIComponent(agentId)}`,
      cookie,
      AI_ERROR.SESSION_MISSING,
    ),
  );
  return payload.status;
}

/**
 * 读取会话内 AskUser 提问状态(D-06):从持久化消息的 tool_call/tool_result
 * 与 user metadata askUserLaterAnswer 重建。
 */
export async function readSessionAskUserState(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<SessionAskUserState[]> {
  const messages = await fetchSessionMessages(
    agentId,
    sessionId,
    cookie,
    CHAT_HISTORY_MAX,
  );
  return deriveAskUserStates(messages).map((state) => ({ ...state }));
}

/** 取会话事件重放位点(GET /sessions/{id}/messages 的 event_cursor):
    事件流订阅的 after 起点——run 结束 checkpoint 写入,上一轮残帧全部
    位于位点之前,订阅只重放本轮事件。 */
export async function getSessionEventCursor(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<string | null> {
  const payload = sessionCursorSchema.parse(
    await agentFetchJson(
      `/sessions/${encodeURIComponent(sessionId)}/messages?agent_id=${encodeURIComponent(agentId)}&limit=1`,
      cookie,
      AI_ERROR.SESSION_MISSING,
    ),
  );
  return payload.event_cursor;
}

/** 取会话历史消息最新一页(GET /sessions/{id}/messages):python Msg
    裁剪为 UI message 视图——user/assistant 的 text 块、附件消息整条滤除
    且其元数据还原为主消息的 file 部件、assistant 消息的 AskUser 提问
    重建为 data-ask-user 部件;system 与无部件消息(错误空回复)不进视图;
    chronological 正序直出。 */
export async function listSessionMessages(
  agentId: string,
  sessionId: string,
  cookie: string,
  options?: { limit?: number },
): Promise<ChatMessageView[]> {
  const limit = options?.limit ?? CHAT_HISTORY_DEFAULT;
  const messages = await fetchSessionMessages(
    agentId,
    sessionId,
    cookie,
    limit,
  );
  const askUserStates = deriveAskUserStates(messages);
  const views: ChatMessageView[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.name === CHAT_ATTACHMENT_MSG_NAME) continue;
    const textParts = message.content
      .filter(
        (block): block is { type: "text"; text: string } =>
          block.type === "text" && (block.text ?? "").length > 0,
      )
      .map((block) => ({ type: "text" as const, text: block.text }));
    const metaResult = chatMsgAttachmentMetasSchema.safeParse(
      (message.metadata as { attachments?: unknown } | undefined)?.attachments,
    );
    const fileParts = metaResult.success
      ? metaResult.data.map((meta) => ({
          type: "file" as const,
          mediaType: meta.mediaType,
          filename: meta.filename,
          status: meta.status,
        }))
      : [];
    const askUserParts =
      message.role === "assistant"
        ? askUserStates
            .filter((state) => state.replyId === message.id)
            .map((state) => ({
              type: ASK_USER_PART,
              id: state.toolCallId,
              data: {
                toolCallId: state.toolCallId,
                replyId: state.replyId,
                status: state.status,
                questions: state.questions,
                answers: state.answers,
              },
            }))
        : [];
    const parts = [...fileParts, ...textParts, ...askUserParts];
    if (parts.length === 0) continue;
    views.push({
      id: message.id,
      role: message.role,
      parts,
      createdAt: message.created_at,
    });
  }
  return views;
}

export async function subscribeSessionStream(
  agentId: string,
  sessionId: string,
  cookie: string,
  options?: { signal?: AbortSignal; after?: string | null },
): Promise<ReadableStream<Uint8Array>> {
  const afterQuery = options?.after
    ? `&after=${encodeURIComponent(options.after)}`
    : "";
  const response = await fetch(
    `${AGENT_SERVICE_URL}/sessions/${encodeURIComponent(sessionId)}/stream?agent_id=${encodeURIComponent(agentId)}${afterQuery}`,
    { headers: { cookie }, signal: options?.signal },
  );
  if (!response.ok || !response.body) {
    throw new Error(`agent-service 事件流响应状态 ${response.status}`);
  }
  return response.body;
}

/** 会话创建回执:框架回 session_id,折算为统一 id 词汇。 */
const chatSessionCreatedSchema = z.object({ session_id: z.string() });

/** 会话配置列表 wire 形状(AXY-62):只取比对所需字段,其余字段由 zod
    剥离;快照冻结面为 chat_model_config 的类型/凭据标识/模型名。 */
const sessionConfigListWireSchema = z.object({
  sessions: z.array(
    z.object({
      session: z.object({
        id: z.string(),
        config: z.object({
          chat_model_config: z
            .object({
              type: z.string(),
              credential_id: z.string(),
              model: z.string(),
            })
            .nullable(),
        }),
      }),
    }),
  ),
});

/** 会话模型配置三元组(AXY-62):wire chat_model_config 的冻结比对面
    (类型/凭据标识/模型名);密钥不在其中,按凭据标识由框架实时解析。 */
export interface SessionModelTriple {
  type: string;
  credentialId: string;
  model: string;
}

/** 会话配置快照读取(AXY-62):经会话列表读指定会话的 chat_model_config
    比对面,会话不存在归 SESSION_MISSING。 */
export async function readSessionChatConfig(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<SessionModelTriple | null> {
  const payload = sessionConfigListWireSchema.parse(
    await agentFetchJson(
      `/sessions/?agent_id=${encodeURIComponent(agentId)}`,
      cookie,
      AI_ERROR.AGENT_MISSING,
    ),
  );
  const view = payload.sessions.find((entry) => entry.session.id === sessionId);
  if (view === undefined) {
    throw new ApiError(AI_ERROR.SESSION_MISSING);
  }
  const wire = view.session.config.chat_model_config;
  return wire === null
    ? null
    : { type: wire.type, credentialId: wire.credential_id, model: wire.model };
}

/** 会话配置刷新(AXY-62):PUT /sessions/{id} 整体替换 chat_model_config,
    运行中被框架 409 拒绝时归"运行中跳过",不向上抛错。 */
export async function syncSessionChatConfig(
  agentId: string,
  sessionId: string,
  triple: SessionModelTriple,
  cookie: string,
): Promise<"synced" | "running-skipped"> {
  const response = await fetch(
    `${AGENT_SERVICE_URL}/sessions/${encodeURIComponent(sessionId)}?agent_id=${encodeURIComponent(agentId)}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        chat_model_config: {
          type: triple.type,
          credential_id: triple.credentialId,
          model: triple.model,
          model_class: "",
          parameters: {},
        },
      }),
    },
  );
  if (response.ok) {
    return "synced";
  }
  if (response.status === 409) {
    return "running-skipped";
  }
  throw new Error(`agent-service 会话配置刷新响应状态 ${response.status}`);
}

/** chat 域创建会话:以 agent 绑定的模型配置(管理端配置,经读路径装配)
    组装 chat_model_config,POST /sessions/ 挂到指定 agent,回资源 id。 */
export async function chatCreateSession(
  agentId: string,
  modelConfig: { providerType: string; credentialId: string; model: string },
  cookie: string,
): Promise<{ id: string }> {
  const created = chatSessionCreatedSchema.parse(
    await agentFetchJson("/sessions/", cookie, AI_ERROR.AGENT_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        agent_id: agentId,
        chat_model_config: {
          type: modelConfig.providerType,
          credential_id: modelConfig.credentialId,
          model: modelConfig.model,
          model_class: "",
          parameters: {},
        },
      }),
    }),
  );
  return { id: created.session_id };
}

/** admin 域列 agent:平台 agent 清单含系统提示词与框架配置,管理页取数用。 */
export async function adminListAgents(
  cookie: string,
): Promise<AdminAgentSummary[]> {
  const payload = adminListAgentsSchema.parse(
    await agentFetchJson("/agent/", cookie, AI_ERROR.AGENT_MISSING),
  );
  return payload.agents.map((agent) => ({
    id: agent.id,
    name: agent.data.name,
    systemPrompt: agent.data.system_prompt,
    createdAt: agent.created_at,
    editable: agent.editable,
    chatConfig: chatConfigFromWire(agent.data.chat_config),
  }));
}

/** 框架定时调度转发(AXY-32,公开 /schedule/ REST,用户自身凭据):
    注册/更新/删除/列查询——投送域同步编排的唯一调度通道(D-07)。
    载荷形对齐框架公开 schema:cron 表达式 + IANA 时区 + 激活窗口 +
    chat_model_config(到点自动建会话) + enabled + stateful。 */
export async function adminCreateSchedule(
  input: {
    name: string;
    description: string;
    cronExpression: string;
    timezone: string;
    agentId: string;
    chatModelConfig: {
      type: string;
      credentialId: string;
      model: string;
      modelClass: string;
      parameters: Record<string, unknown>;
    };
    enabled: boolean;
    stateful: boolean;
  },
  cookie: string,
): Promise<{ scheduleId: string }> {
  const payload = adminScheduleCreatedSchema.parse(
    await agentFetchJson(
      "/schedule/",
      cookie,
      DISPATCH_ERROR.SCHEDULE_UNAVAILABLE,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: input.name,
          description: input.description,
          cron_expression: input.cronExpression,
          timezone: input.timezone,
          agent_id: input.agentId,
          chat_model_config: {
            type: input.chatModelConfig.type,
            credential_id: input.chatModelConfig.credentialId,
            model: input.chatModelConfig.model,
            model_class: input.chatModelConfig.modelClass,
            parameters: input.chatModelConfig.parameters,
          },
          enabled: input.enabled,
          stateful: input.stateful,
          permission_mode: "dont_ask",
        }),
      },
    ),
  );
  return { scheduleId: payload.schedule_id };
}

export async function adminUpdateSchedule(
  scheduleId: string,
  input: {
    cronExpression?: string;
    timezone?: string;
    enabled?: boolean;
    description?: string;
  },
  cookie: string,
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (input.cronExpression !== undefined) {
    body.cron_expression = input.cronExpression;
  }
  if (input.timezone !== undefined) {
    body.timezone = input.timezone;
  }
  if (input.enabled !== undefined) {
    body.enabled = input.enabled;
  }
  if (input.description !== undefined) {
    body.description = input.description;
  }
  await agentFetchJson(
    `/schedule/${encodeURIComponent(scheduleId)}`,
    cookie,
    DISPATCH_ERROR.SCHEDULE_UNAVAILABLE,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function adminDeleteSchedule(
  scheduleId: string,
  cookie: string,
): Promise<void> {
  await agentFetchJson(
    `/schedule/${encodeURIComponent(scheduleId)}`,
    cookie,
    DISPATCH_ERROR.SCHEDULE_UNAVAILABLE,
    { method: "DELETE" },
  );
}

export async function adminListSchedules(cookie: string): Promise<{
  schedules: Array<{
    id: string;
    agent_id: string;
    enabled: boolean;
    name: string;
  }>;
}> {
  const payload = adminScheduleListSchema.parse(
    await agentFetchJson(
      "/schedule/",
      cookie,
      DISPATCH_ERROR.SCHEDULE_UNAVAILABLE,
    ),
  );
  return {
    schedules: payload.schedules.map((schedule) => ({
      id: schedule.id,
      agent_id: schedule.agent_id,
      enabled: schedule.data.enabled,
      name: schedule.data.name,
    })),
  };
}

/** admin 域创建 agent(AXY-31):框架 POST /agent/ 转发,camelCase 入参
    折算框架载荷(名称必填;系统提示词/对话配置可选,留空走框架出厂默认),
    创建回执折算资源 id;模型绑定不经框架,归 Next 侧绑定表。 */
export async function adminCreateAgent(
  input: AdminAgentCreateInput,
  cookie: string,
): Promise<{ id: string }> {
  const body: Record<string, unknown> = { name: input.name };
  if (input.systemPrompt !== undefined) {
    body.system_prompt = input.systemPrompt;
  }
  if (input.chatConfig !== undefined) {
    body.chat_config = chatConfigToWire(input.chatConfig);
  }
  const payload = adminAgentCreatedSchema.parse(
    await agentFetchJson("/agent/", cookie, AI_ERROR.AGENT_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { id: payload.agent_id };
}

/** admin 域删除 agent(AXY-31):框架 DELETE /agent/{id} 转发,框架级联
    删其全部会话,204 空回执;404(不存在/重复删除)归一缺失码。 */
export async function adminDeleteAgent(
  agentId: string,
  cookie: string,
): Promise<void> {
  await agentFetchJson(
    `/agent/${encodeURIComponent(agentId)}`,
    cookie,
    AI_ERROR.AGENT_MISSING,
    { method: "DELETE" },
  );
}

/** admin 域更新 agent:部分更新(PATCH 语义,仅提交字段参与合并)。 */
export async function adminUpdateAgent(
  agentId: string,
  input: AdminAgentWriteInput,
  cookie: string,
): Promise<AdminAgentSummary> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) {
    body.name = input.name;
  }
  if (input.systemPrompt !== undefined) {
    body.system_prompt = input.systemPrompt;
  }
  if (input.chatConfig !== undefined) {
    body.chat_config = chatConfigToWire(input.chatConfig);
  }
  const payload = adminAgentRecordSchema.parse(
    await agentFetchJson(
      `/agent/${encodeURIComponent(agentId)}`,
      cookie,
      AI_ERROR.AGENT_MISSING,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    ),
  );
  return {
    id: payload.id,
    name: payload.data.name,
    systemPrompt: payload.data.system_prompt,
    createdAt: payload.created_at,
    editable: payload.editable,
    chatConfig: chatConfigFromWire(payload.data.chat_config),
  };
}

/** 凭据类型注册表项:官方类型判别值与展示名(管理端类型下拉源)。 */
export type CredentialTypeItem = { type: string; title: string };

/** 官方凭据类型注册表 wire 消费面:title 展示名 + properties.type.const
 *  判别值,其余字段不进消费面(零镜像)。 */
const credentialSchemasSchema = z.object({
  schemas: z.array(
    z.object({
      title: z.string(),
      properties: z.object({
        type: z.object({ const: z.string() }),
      }),
    }),
  ),
});

/** admin 域列凭据类型注册表:GET /credential/schemas 官方类型映射,
 *  管理端模型配置表单的类型下拉数据源。 */
export async function adminListCredentialTypes(
  cookie: string,
): Promise<CredentialTypeItem[]> {
  const payload = credentialSchemasSchema.parse(
    await agentFetchJson("/credential/schemas", cookie, AI_ERROR.AGENT_MISSING),
  );
  return payload.schemas.map((schema) => ({
    type: schema.properties.type.const,
    title: schema.title,
  }));
}

/** 凭据创建回执:框架回 credential_id,折算为统一 id 词汇。 */
const credentialCreatedSchema = z.object({ credential_id: z.string() });

/** 组装框架凭据 payload:camelCase 入参映射官方凭据 schema 字段,
 *  baseUrl 缺省不带上(交框架出厂默认)。 */
function credentialDataPayload(input: {
  type: string;
  name: string;
  apiKey: string;
  baseUrl?: string;
}): Record<string, string> {
  const data: Record<string, string> = {
    type: input.type,
    name: input.name,
    api_key: input.apiKey,
  };
  if (input.baseUrl !== undefined) {
    data.base_url = input.baseUrl;
  }
  return data;
}

/** admin 域创建凭据:框架凭据存储,属主=当前管理员会话,回凭据 id。 */
export async function adminCreateCredential(
  input: { type: string; name: string; apiKey: string; baseUrl?: string },
  cookie: string,
): Promise<{ id: string }> {
  const payload = credentialCreatedSchema.parse(
    await agentFetchJson("/credential/", cookie, AI_ERROR.AGENT_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: credentialDataPayload(input) }),
    }),
  );
  return { id: payload.credential_id };
}

/** admin 域更新凭据:框架凭据 payload 全量替换(apiKey 留空补旧值由
 *  服务层组装),属主解析交框架 resolve_for_edit。 */
export async function adminUpdateCredential(
  credentialId: string,
  input: { type: string; name: string; apiKey: string; baseUrl?: string },
  cookie: string,
): Promise<void> {
  await agentFetchJson(
    `/credential/${encodeURIComponent(credentialId)}`,
    cookie,
    AI_ERROR.AGENT_MISSING,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: credentialDataPayload(input) }),
    },
  );
}

/** 凭据列表 wire 消费面(自有记录不掩码):id + 原始 data payload,
 *  更新链补旧密钥专用(密钥只在此消费面短暂驻留,不出 Next 域响应)。 */
const adminCredentialsSchema = z.object({
  credentials: z.array(
    z.object({
      id: z.string(),
      data: z.record(z.string(), z.unknown()),
    }),
  ),
});

/** admin 域列自有凭据完整载荷:GET /credential/(属主=当前管理员,不掩码)。 */
export async function adminListCredentials(
  cookie: string,
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const payload = adminCredentialsSchema.parse(
    await agentFetchJson("/credential/", cookie, AI_ERROR.AGENT_MISSING),
  );
  return payload.credentials;
}

/** admin 域删除凭据:框架凭据存储删除,204 空回执。 */
export async function adminDeleteCredential(
  credentialId: string,
  cookie: string,
): Promise<void> {
  await agentFetchJson(
    `/credential/${encodeURIComponent(credentialId)}`,
    cookie,
    AI_ERROR.AGENT_MISSING,
    { method: "DELETE" },
  );
}

const AGENT_SERVICE_URL =
  process.env.AGENT_SERVICE_URL ?? "http://127.0.0.1:8000";

const JSON_TIMEOUT_MS = 15_000;

/** python 端点 JSON 访问通用形:Cookie 头透传;404 折算调用方指定的缺失
    契约码,其余非成功状态原样上抛。 */
async function agentFetchJson(
  path: string,
  cookie: string,
  missingCode: AiErrorCode | DispatchErrorCode,
  init?: RequestInit,
): Promise<unknown> {
  const response = await fetch(`${AGENT_SERVICE_URL}${path}`, {
    ...init,
    headers: { cookie, ...init?.headers },
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });
  if (response.status === 404) {
    throw new ApiError(missingCode);
  }
  if (!response.ok) {
    throw new Error(`agent-service 响应状态 ${response.status}`);
  }
  // 删除等无响应体端点回 204:跳过 JSON 解析直接空回执
  if (response.status === 204) {
    return undefined;
  }
  return response.json();
}

/** 简答批改回执 wire 形(python /grading 响应,零镜像只取消费面):
    三值判定标签仅作诊断参考,Next 侧以 deriveShortAnswerVerdict 推导为准。 */
const agentGradingResultSchema = z.object({
  points: z.array(
    z.object({
      answered: z.boolean(),
      pointText: z.string(),
      comment: z.string(),
    }),
  ),
});
export type AgentGradingResult = z.infer<typeof agentGradingResultSchema>;

export async function gradeShortAnswerViaAgent(
  input: {
    agentId: string;
    modelConfig: { providerType: string; credentialId: string; model: string };
    stem: string;
    keyPoints: string[];
    answer: string;
  },
  cookie: string,
): Promise<AgentGradingResult> {
  return agentGradingResultSchema.parse(
    await agentFetchJson("/grading", cookie, AI_ERROR.MODEL_MISSING, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        agent_id: input.agentId,
        chat_model_config: {
          type: input.modelConfig.providerType,
          credential_id: input.modelConfig.credentialId,
          model: input.modelConfig.model,
          model_class: "",
          parameters: {},
        },
        stem: input.stem,
        key_points: input.keyPoints,
        answer: input.answer,
      }),
    }),
  );
}
