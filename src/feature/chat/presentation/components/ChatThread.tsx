"use client";

/**
 * 单会话聊天线程(useChat 托管消息流):页面载入拉取会话历史重放,
 * 双气泡消息列(assistant 经 markdown 渲染)、流式光标、失败重试行与
 * 输入区;消息列吸底滚动——载入落定与流式更新跟随底部,用户上滑暂停
 * 跟随,滑回底部恢复;transport 指向自有触发端点,agent/会话目标逐
 * 请求附加。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useTranslations } from "next-intl";

import {
  QUIZ_CHANGED_PART,
  QUIZ_FAILED_PART,
  QUIZ_STARTED_PART,
  quizFailedDataSchema,
  quizStartedDataSchema,
} from "@/share/ai/bank-events";
import {
  CALENDAR_CHANGED_PART,
  CALENDAR_DELETE_CONFIRM_PART,
  type CalendarDeleteConfirmData,
} from "@/share/ai/calendar-events";
import {
  PLAN_CHANGED_PART,
  PLAN_DELETE_CONFIRM_PART,
  type PlanDeleteConfirmData,
} from "@/share/ai/plan-events";
import {
  CLASSROOM_CHANGED_PART,
  CLASSROOM_DELETE_CONFIRM_PART,
  type ClassroomChangedData,
  type ClassroomDeleteConfirmData,
} from "@/share/ai/classroom-events";
import {
  CHAT_ATTACHMENT_STATUS_PART,
  chatAttachmentStatusDataSchema,
} from "@/share/ai/chat-attachment-events";
import { confirmCalendarDelete } from "@/feature/calendar/requests";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { useBankStore } from "@/feature/bank/presentation/store";
import { usePlanStore } from "@/feature/plan/presentation/store";
import { useClassroomStore } from "@/feature/classroom/presentation/store";
import { fetchChatMessages } from "@/feature/chat/requests";
import { useApiFailureHandler } from "@/share/api/contract";
import {
  CHAT_ATTACHMENT_ALLOWED_EXTENSIONS,
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_MAX_COUNT,
  CHAT_ATTACHMENT_MEDIA_TYPES,
  CHAT_TEXT_MAX,
  attachmentDataUrlByteSize,
  parseAttachmentExtension,
  type ChatMessageView,
} from "@/feature/chat/validation";

import ChatAttachmentButton from "./ChatAttachmentButton";
import ChatAttachmentChips, {
  type PendingAttachment,
} from "./ChatAttachmentChips";
import ChatAttachmentFailed from "./ChatAttachmentFailed";
import ChatMarkdown from "./ChatMarkdown";
import RoleConfirmCard from "./RoleConfirmCard";

type ChatTarget = { agentId: string; sessionId: string };

/** 对话内出题状态提示:开始承载目标科目章节,未完成承载原因。 */
type QuizNotice =
  | { kind: "running"; subject: string; chapter: string }
  | { kind: "failed"; reason: string }
  | null;

type HistoryState = "loading" | "ready" | "failed";

/** 吸底判定:滚动距底小于该像素视为在底部。 */
const PINNED_GAP = 40;

/** 历史视图转 UI message:附件部件折算为 FileUIPart(url 空串占位,展示
    只消费文件名与状态;状态随部件透传供失败态呈现)。 */
function toUiMessages(views: ChatMessageView[]): UIMessage[] {
  return views.map((view) => ({
    id: view.id,
    role: view.role,
    parts: view.parts.map((part) =>
      part.type === "text"
        ? part
        : {
            type: "file" as const,
            mediaType: part.mediaType,
            filename: part.filename,
            url: "",
            status: part.status,
          },
    ),
  })) as unknown as UIMessage[];
}

/** 取消息内附件部件的展示信息(文件名与状态,状态缺省视为可引用)。 */
function attachmentPartsOf(message: UIMessage): Array<{
  filename: string;
  status?: string;
  mediaType: string;
  url: string;
}> {
  return message.parts
    .filter((part) => part.type === "file")
    .map((part) => ({
      filename: (part as { filename?: string }).filename ?? "",
      status: (part as { status?: string }).status,
      mediaType: (part as { mediaType?: string }).mediaType ?? "",
      url: (part as { url?: string }).url ?? "",
    }));
}

/** 读文件为 data URL(选择装配的转换步)。 */
function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function ChatThread({ target }: { target: ChatTarget }) {
  const t = useTranslations("chat");
  // transport 会话级稳定(useMemo):useChat 重建面收敛,事件消费扩展后
  // 不因每渲染新建 transport 放大重挂载
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat" }),
    [],
  );
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<HistoryState>("loading");
  const [pinned, setPinned] = useState(true);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmActionError, setConfirmActionError] = useState<string | null>(
    null,
  );
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [quizNotice, setQuizNotice] = useState<QuizNotice>(null);
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, setMessages, status, error, regenerate } =
    useChat({
      transport,
      onData: (part: { type: string; data?: unknown }) => {
        // 日程变更事件(transient):同屏日历整域重取,不入消息历史
        if (part.type === CALENDAR_CHANGED_PART) {
          void useCalendarStore.getState().invalidateAll();
        }
        // 出题变更事件(transient):同屏题库整域重取,不入消息历史
        if (part.type === QUIZ_CHANGED_PART) {
          void useBankStore.getState().invalidateAll();
          setQuizNotice(null);
        }
        // 出题开始/未完成(transient):对话内状态提示,完成或再次开始时
        // 置换;载荷 schema 复验,解析失败静默忽略(提示非关键路径)
        if (part.type === QUIZ_STARTED_PART) {
          const data = quizStartedDataSchema.safeParse(part.data);
          if (data.success) {
            setQuizNotice({
              kind: "running",
              subject: data.data.subject,
              chapter: data.data.chapter,
            });
          }
        }
        if (part.type === QUIZ_FAILED_PART) {
          const data = quizFailedDataSchema.safeParse(part.data);
          if (data.success) {
            setQuizNotice({ kind: "failed", reason: data.data.reason });
          }
        }
        // 计划变更事件(transient):同屏计划视图整域重取(AXY-41);归属
        // 动作(entryId 非空,收纳/移出/计划内新建)对日历域亦为新条目或
        // 归属变化,追加日历整域失效——周视图即时去陈旧,整域重取幂等
        // (开发者裁定小修正,2026-12-14)
        if (part.type === PLAN_CHANGED_PART) {
          void usePlanStore.getState().invalidateAll();
          const data = part.data as { entryId?: string | null } | undefined;
          if (data?.entryId) {
            void useCalendarStore.getState().invalidateAll();
          }
        }
        // 课堂代码变更事件(transient,AXY-39):同屏课堂视图整域重取;
        // created 自动打开与 deleted 回落编排内化 classroom store
        if (part.type === CLASSROOM_CHANGED_PART) {
          const data = part.data as ClassroomChangedData | undefined;
          if (data) {
            void useClassroomStore.getState().onClassroomChanged(data);
          }
        }
        // 附件失败状态(transient):对应附件部件标记失败态,失败提示
        // 与移除重试入口随消息气泡呈现
        if (part.type === CHAT_ATTACHMENT_STATUS_PART) {
          const status = chatAttachmentStatusDataSchema.safeParse(part.data);
          if (!status.success) return;
          setMessages((prev) => {
            let lastUserIndex = -1;
            for (let i = prev.length - 1; i >= 0; i--) {
              if (prev[i]!.role === "user") {
                lastUserIndex = i;
                break;
              }
            }
            if (lastUserIndex < 0) return prev;
            const message = prev[lastUserIndex]!;
            let fileIndex = -1;
            const parts = message.parts.map((p) => {
              if (p.type !== "file") return p;
              fileIndex += 1;
              const hit = status.data.failed.some(
                (entry) =>
                  entry.index === fileIndex &&
                  entry.filename ===
                    ((p as { filename?: string }).filename ?? ""),
              );
              return hit ? ({ ...p, status: "failed" } as typeof p) : p;
            });
            const next = [...prev];
            next[lastUserIndex] = { ...message, parts };
            return next;
          });
        }
      },
    });

  const loadHistory = useCallback(() => {
    const seq = ++historyLoadSeq.current;
    void fetchChatMessages(target.agentId, target.sessionId).then((result) => {
      if (seq !== historyLoadSeq.current) return;
      if (!result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setHistoryState("failed"),
        });
        return;
      }
      setMessages(toUiMessages(result.data));
      setHistoryState("ready");
    });
  }, [target, setMessages, handleApiFailure]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < PINNED_GAP);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinned) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, historyState, pinned]);

  const retryHistory = () => {
    setHistoryState("loading");
    loadHistory();
  };

  /** 确认点击:先标记确认(本人会话),成功后 sendMessage 通知 AI 继续执行
   *  删除段(通知文本随卡片域词汇);标记失败(缺失/过期)呈失效文案。 */
  const handleConfirmDelete = (requestId: string, confirmedNotice: string) => {
    void (async () => {
      setConfirmSubmitting(true);
      setConfirmActionError(null);
      const result = await confirmCalendarDelete(requestId);
      setConfirmSubmitting(false);
      if (!result.ok) {
        await handleApiFailure(result, {
          onFailure: () => setConfirmActionError(t("confirmCard.expired")),
        });
        return;
      }
      sendMessage(
        { text: confirmedNotice },
        { body: { agentId: target.agentId, sessionId: target.sessionId } },
      );
    })();
  };

  /** 取消点击:仅 sendMessage 通知 AI(未删除),不调标记接口(通知文本随
   *  卡片域词汇)。 */
  const handleCancelDelete = (requestId: string, cancelNotice: string) => {
    void requestId;
    sendMessage(
      { text: cancelNotice },
      { body: { agentId: target.agentId, sessionId: target.sessionId } },
    );
  };

  /** 附件选择装配:逐文件校验(扩展名/数量/空文件/大小),合格者转
   *  dataUrl 入 chip,mediaType 由扩展名映射同源;违反呈现对应文案且
   *  不装配该文件,其余合格文件照常装配。 */
  const handleFilesSelected = (files: FileList) => {
    void (async () => {
      setAttachmentError(null);
      const accepted: PendingAttachment[] = [];
      let rejection: string | null = null;
      for (const file of Array.from(files)) {
        const extension = parseAttachmentExtension(file.name);
        if (extension === null) {
          rejection = t("error.attachmentExtension");
          continue;
        }
        if (
          pendingAttachments.length + accepted.length >=
          CHAT_ATTACHMENT_MAX_COUNT
        ) {
          rejection = t("error.attachmentTooMany");
          continue;
        }
        if (file.size === 0) {
          rejection = t("error.attachmentEmpty");
          continue;
        }
        if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
          rejection = t("error.attachmentTooLarge");
          continue;
        }
        accepted.push({
          filename: file.name,
          size: file.size,
          mediaType: CHAT_ATTACHMENT_MEDIA_TYPES[extension],
          dataUrl: await readFileDataUrl(file),
        });
      }
      if (rejection !== null) setAttachmentError(rejection);
      if (accepted.length > 0) {
        setPendingAttachments((prev) => [...prev, ...accepted]);
      }
    })();
  };

  /** 已选附件移除:从 chip 列表移除对应序号。 */
  const handleRemoveAttachment = (index: number) => {
    setAttachmentError(null);
    setPendingAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  /** 失败附件移除重试:原消息失败标记保留,预填该消息可读附件供重附
   *  重发整条消息。 */
  const handleRemoveRetry = (messageId: string) => {
    const message = messages.find((item) => item.id === messageId);
    if (!message) return;
    setPendingAttachments(
      attachmentPartsOf(message)
        .filter((attachment) => attachment.status !== "failed")
        .filter((attachment) => attachment.url !== "")
        .map((attachment) => ({
          filename: attachment.filename,
          size: attachmentDataUrlByteSize(attachment.url),
          mediaType: attachment.mediaType,
          dataUrl: attachment.url,
        })),
    );
    setAttachmentError(null);
  };

  const busy = status === "submitted" || status === "streaming";
  const lastMessageId = messages.at(-1)?.id;
  const send = async () => {
    const text = value.trim();
    if (text.length === 0 || busy) return;
    // 课堂代码未保存修改先静默入库(BR-10,U-2-1a):best-effort,失败由
    // store 内化不阻塞对话轮(TR-04);AI 读写基于入库最新内容
    await useClassroomStore.getState().flushForAiRound();
    const files = pendingAttachments.map((attachment) => ({
      type: "file" as const,
      mediaType: attachment.mediaType,
      filename: attachment.filename,
      url: attachment.dataUrl,
    }));
    void sendMessage(files.length > 0 ? { text, files } : { text }, {
      body: { agentId: target.agentId, sessionId: target.sessionId },
    });
    setValue("");
    setPendingAttachments([]);
    setAttachmentError(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        {historyState === "loading" ? (
          <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
            {t("history.loading")}
          </div>
        ) : historyState === "failed" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("history.loadFailed")}</span>
              <button
                type="button"
                onClick={retryHistory}
                className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
              >
                {t("message.retry")}
              </button>
            </div>
            <span>{t("empty.greeting")}</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <span className="text-2xl" aria-hidden>
              💬
            </span>
            <span>{t("empty.greeting")}</span>
          </div>
        ) : (
          messages.map((message) => {
            const isUser = message.role === "user";
            const text = message.parts
              .map((part) => (part.type === "text" ? part.text : ""))
              .join("");
            // 确认卡片部件(非 transient,留存对话流):载荷最小集
            const confirmData = (
              message.parts.find(
                (part) => part.type === CALENDAR_DELETE_CONFIRM_PART,
              ) as { data?: unknown } | undefined
            )?.data as CalendarDeleteConfirmData | undefined;
            // 计划删除确认卡片部件(AXY-41,同形态复用)
            const planConfirmData = (
              message.parts.find(
                (part) => part.type === PLAN_DELETE_CONFIRM_PART,
              ) as { data?: unknown } | undefined
            )?.data as PlanDeleteConfirmData | undefined;
            // 课堂代码删除确认卡片部件(AXY-39,同形态复用)
            const classroomConfirmData = (
              message.parts.find(
                (part) => part.type === CLASSROOM_DELETE_CONFIRM_PART,
              ) as { data?: unknown } | undefined
            )?.data as ClassroomDeleteConfirmData | undefined;
            const isFailed =
              !isUser && error != null && message.id === lastMessageId;
            const isStreamingLast =
              !isUser && !isFailed && busy && message.id === lastMessageId;
            const attachments = attachmentPartsOf(message);
            const failedAttachments = isUser
              ? attachments.filter(
                  (attachment) => attachment.status === "failed",
                )
              : [];
            return (
              <div
                key={message.id}
                className={`flex flex-col gap-2 ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                {isFailed ? (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("message.failed")}</span>
                    <button
                      type="button"
                      onClick={() => regenerate()}
                      className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                    >
                      {t("message.retry")}
                    </button>
                  </div>
                ) : (
                  <div
                    className={`relative max-w-[70%] break-words rounded-xl px-4 py-2 text-sm leading-6 ${
                      isUser
                        ? "whitespace-pre-wrap rounded-br-sm bg-primary text-primary-foreground"
                        : "rounded-bl-sm bg-muted text-foreground"
                    }`}
                  >
                    {isUser &&
                      attachments.map((attachment, index) => (
                        <span
                          key={`${attachment.filename}-${index}`}
                          className="mb-1 flex items-center gap-1 rounded-md bg-primary-foreground/15 px-2 py-0.5 text-xs"
                        >
                          <span aria-hidden>📎</span>
                          <span>{attachment.filename}</span>
                        </span>
                      ))}
                    {isUser ? text : <ChatMarkdown text={text} />}
                    {isStreamingLast && (
                      <span
                        aria-hidden
                        className="absolute bottom-2 right-3 h-4 w-2 animate-pulse bg-primary"
                      />
                    )}
                  </div>
                )}
                {!isFailed &&
                  failedAttachments.map((attachment) => (
                    <ChatAttachmentFailed
                      key={attachment.filename}
                      filename={attachment.filename}
                      message={t("attachment.failed")}
                      retryLabel={t("attachment.removeRetry")}
                      onRemoveRetry={() => handleRemoveRetry(message.id)}
                    />
                  ))}
                {/* 删除确认卡片(AC-3):目标标题只读呈现,未经确认不删除 */}
                {!isFailed && confirmData !== undefined && (
                  <RoleConfirmCard
                    title={t("confirmCard.title")}
                    variant="destructive"
                    nameLabel={t("confirmCard.nameLabel")}
                    nameValue={confirmData.title}
                    nameMaxLength={50}
                    contentLabel={t("confirmCard.contentLabel")}
                    contentValue=""
                    actionError={confirmActionError}
                    submitting={confirmSubmitting}
                    confirmText={t("confirmCard.confirm")}
                    cancelText={t("confirmCard.cancel")}
                    onConfirm={() =>
                      handleConfirmDelete(
                        confirmData.requestId,
                        t("confirmCard.confirmedNotice"),
                      )
                    }
                    onCancel={() =>
                      handleCancelDelete(
                        confirmData.requestId,
                        t("confirmCard.cancelNotice"),
                      )
                    }
                  />
                )}
                {/* 计划删除确认卡片(AC-4,同形态复用):计划名只读呈现,
                    确认标记复用 confirm-delete 域无关端点 */}
                {!isFailed && planConfirmData !== undefined && (
                  <RoleConfirmCard
                    title={t("confirmCardPlan.title")}
                    variant="destructive"
                    nameLabel={t("confirmCardPlan.nameLabel")}
                    nameValue={planConfirmData.planName}
                    nameMaxLength={50}
                    contentLabel={t("confirmCard.contentLabel")}
                    contentValue=""
                    actionError={confirmActionError}
                    submitting={confirmSubmitting}
                    confirmText={t("confirmCard.confirm")}
                    cancelText={t("confirmCard.cancel")}
                    onConfirm={() =>
                      handleConfirmDelete(
                        planConfirmData.requestId,
                        t("confirmCardPlan.confirmedNotice"),
                      )
                    }
                    onCancel={() =>
                      handleCancelDelete(
                        planConfirmData.requestId,
                        t("confirmCardPlan.cancelNotice"),
                      )
                    }
                  />
                )}
                {/* 课堂代码删除确认卡片(AXY-39,同形态复用):代码名只读呈现,
                    确认标记复用 confirm-delete 域无关端点 */}
                {!isFailed && classroomConfirmData !== undefined && (
                  <RoleConfirmCard
                    title={t("confirmCardClassroom.title")}
                    variant="destructive"
                    nameLabel={t("confirmCardClassroom.nameLabel")}
                    nameValue={classroomConfirmData.codeName}
                    nameMaxLength={50}
                    contentLabel={t("confirmCard.contentLabel")}
                    contentValue=""
                    actionError={confirmActionError}
                    submitting={confirmSubmitting}
                    confirmText={t("confirmCard.confirm")}
                    cancelText={t("confirmCard.cancel")}
                    onConfirm={() =>
                      handleConfirmDelete(
                        classroomConfirmData.requestId,
                        t("confirmCardClassroom.confirmedNotice"),
                      )
                    }
                    onCancel={() =>
                      handleCancelDelete(
                        classroomConfirmData.requestId,
                        t("confirmCardClassroom.cancelNotice"),
                      )
                    }
                  />
                )}
              </div>
            );
          })
        )}
      </div>
      <div className="border-t border-border p-3">
        {quizNotice && (
          <p
            className="px-1 pb-1 text-xs text-muted-foreground"
            data-testid="chat-quiz-notice"
            role="status"
          >
            {quizNotice.kind === "running"
              ? t("quiz.running", {
                  subject: quizNotice.subject,
                  chapter: quizNotice.chapter,
                })
              : t("quiz.failed", { reason: quizNotice.reason })}
          </p>
        )}
        <ChatAttachmentChips
          attachments={pendingAttachments}
          onRemove={handleRemoveAttachment}
          removeLabel={t("attachment.remove")}
        />
        {attachmentError && (
          <p className="px-1 pt-1 text-xs text-destructive">
            {attachmentError}
          </p>
        )}
        <div className="flex items-end gap-2">
          <ChatAttachmentButton
            label={t("attachment.add")}
            accept={CHAT_ATTACHMENT_ALLOWED_EXTENSIONS.join(",")}
            disabled={busy}
            onFilesSelected={handleFilesSelected}
          />
          <textarea
            rows={2}
            maxLength={CHAT_TEXT_MAX}
            value={value}
            disabled={error != null}
            onChange={(event) => setValue(event.target.value)}
            placeholder={busy ? t("input.busy") : t("input.placeholder")}
            className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-transparent px-4 py-2 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
          />
          <button
            type="button"
            disabled={busy || value.trim().length === 0}
            onClick={send}
            className="h-10 shrink-0 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("input.send")}
          </button>
        </div>
        <div className="mt-2 flex h-4 items-center justify-end text-xs text-muted-foreground">
          {value.length} / {CHAT_TEXT_MAX}
        </div>
      </div>
    </div>
  );
}
