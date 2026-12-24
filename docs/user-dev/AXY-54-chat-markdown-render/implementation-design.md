# 核心实现设计方案: AXY-54 聊天回复表格与代码排版

> 来源: `docs/product/AXY-54-chat-markdown-render/proposal.md`(v1.0 approved)与附录;门一确认后落盘,随第 8 步提交。轻量档口径(`tier: light`)。

## 1. 数据流向

`useChat` 消息 → ChatThread → ChatMessageList(拼接 text 部件) → `ChatMarkdown(text)` → `<Markdown remarkPlugins={[remarkGfm]} components={...}>` → 助手气泡 DOM。纯前端单跳,无请求、无落库、无后端契约变更。

## 2. 模块分工

| 模块 | 职责与落点 |
| --- | --- |
| `src/feature/chat/presentation/components/ChatMarkdown.tsx` | 注册 `remark-gfm`;扩展 `components` 映射:table(外层 `overflow-x-auto` 容器)、thead/tbody/tr/th/td、del、input(只读勾选框样式);pre 渲染代码块(独立底色、横向滚动、从子 code 的 `language-*` 类名提取语言标签,无语言名不渲染标签);行内 code 维持等宽浅底色;既有 p/ul/ol/li/strong/em/h1-h3/pre/code/a/blockquote 样式类名不变 |
| `package.json` / `pnpm-lock.yaml` | 新增直接依赖 `remark-gfm`(4.x minor,ADR-0049 已批准) |
| `ChatMessageList.tsx` | 复用不改(用户/助手分流、流式光标、失败重试) |
| `tests/unit/feature/chat/presentation/components/ChatMarkdown.test.tsx`(新建) | 零桩直测 AC-1~AC-6;保留 `ChatThread.test.tsx` 既有 markdown 样式用例回归 |
| `docs/dev/adr/0049-chat-markdown-gfm.md` + ADR 索引 | 新增 ADR-0049 并修订 ADR-0039 第 5 条 |

## 3. 调用链

页面事件(发送 / 流式更新 / 历史装载 / 重试) → ChatMessageList → ChatMarkdown;前端唯一主线,无后端调用链。

## 4. 错误传播

无新增校验错误与错误 UI;不完整或非法 markdown 按 CommonMark 降级为原文显示,不抛新异常;回复中断走既有失败态与重试链;裸 HTML 沿用 react-markdown 默认转义(ADR-0039 不启用 rehype-raw)。