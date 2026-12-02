/**
 * AI 功能全局侧栏(壳右栏):轨道定位与玻璃底归壳,聊天轨内容归
 * features/chat 组合层(会话选择 + useChat 消息流)。
 */
import { ChatRail } from "@/features/chat";

export default function AiRail() {
  return (
    <aside
      data-testid="ai-rail"
      className="sticky top-0 hidden h-screen w-[360px] shrink-0 flex-col border-l border-border bg-muted/40 lg:flex"
    >
      <ChatRail />
    </aside>
  );
}
