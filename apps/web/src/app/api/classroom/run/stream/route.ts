/**
 * 交互会话下行流端点(SSE GET):桥接事件流逐帧 `data:` 下发,终态事件后
 * 流自然收束;会话守卫与归属校验前置(非 200 响应使 EventSource 进错误
 * 分支,由 store 归一重试标记);客户端断开经订阅取消收口事件流。
 */
import { getCurrentSession } from "@/feature/auth";
import {
  getStreamSessionOwner,
  subscribeEvents,
} from "@/feature/classroom/infrastructure/interactive-bridge";

/** 交互会话下行流端点(GET):SSE 事件帧下行。 */
export async function GET(request: Request): Promise<Response> {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  const session = await getCurrentSession();
  if (!session || !sessionId) {
    return new Response(null, { status: 401 });
  }
  const ownerId = getStreamSessionOwner(sessionId);
  if (ownerId === null || ownerId !== session.user.id) {
    return new Response(null, { status: 404 });
  }
  const encoder = new TextEncoder();
  const events = subscribeEvents(sessionId);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const iterator = events[Symbol.asyncIterator]();
      const onAbort = () => {
        void iterator.return?.(undefined);
      };
      request.signal.addEventListener("abort", onAbort, { once: true });
      try {
        for (;;) {
          const next = await iterator.next();
          if (next.done) {
            break;
          }
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(next.value)}\n\n`),
          );
        }
        controller.close();
      } catch {
        // 客户端断开后的入队异常:流已中止,静默收口
      } finally {
        request.signal.removeEventListener("abort", onAbort);
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
