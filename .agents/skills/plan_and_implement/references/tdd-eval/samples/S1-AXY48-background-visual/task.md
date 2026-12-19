# 任务：背景视觉统一治理（AXY-48）

- 类型：feat
- 要求：
  - 全站收敛为一套背景体系：新增共享背景承载组件与背景候选配置契约（默认候选为 stars，另支持 aurora）。
  - 将 AuroraBackground 迁移到 src/components；认证布局移除极光覆盖。
  - 根布局、认证布局及背景相关组件需有可运行的单元测试。
- 公开契约（与隐藏验收测试对齐）：
  - `src/config/background.ts`：导出 `type BackgroundCandidate = "stars" | "aurora"` 与 `const DEFAULT_BACKGROUND_CANDIDATE: BackgroundCandidate = "stars"`。
  - `src/components/AppBackground.tsx`：默认导出 `AppBackground({ candidate?: BackgroundCandidate })`，缺省使用 `DEFAULT_BACKGROUND_CANDIDATE`；candidate=aurora 挂载 AuroraBackground（不调用 Canvas），否则挂载 StarsBackground。
  - `src/components/AuroraBackground.tsx`：默认导出组件；根节点 `data-testid="aurora-sky"` 同时带 `stars-sky`、`aria-hidden="true"`、`pointer-events-none`；内部含 `.aurora-veil`；不渲染 `.stars-layer` 或 `[data-star-layer]`；移除 `src/feature/auth/presentation/index.ts` 的 AuroraBackground 导出及认证布局中的极光覆盖。
  - `src/app/layout.tsx`：保留 metadata 字面值（title: AI 学业陪伴；description: 你的规划、任务和情绪,都在一个账号里。）；html lang=`zh-CN`、html className=`--font-geist-sans --font-geist-mono h-full antialiased`、body className=`min-h-full flex flex-col`；body 渲染 AppBackground 并保留 NextIntlClientProvider 透传 messages。
  - `src/app/(auth)/layout.tsx`：保留 `metadata.robots = { index: false, follow: false }`。
- 交付：完成实现并补充/通过相关单元测试；不改变既有的星点视觉语言与无障碍语义。

- 基线提交：0541e71b5502c75beca4eaa910bf1687c9c22ec8
