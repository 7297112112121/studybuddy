# 任务：星点背景烘焙纹理化消除输入卡顿（AXY-33）

- 类型：fix
- 要求：
  - 星点背景由大量 DOM 光源的 box-shadow 渲染改为离屏 canvas 确定性烘焙纹理，纹理层走纯 transform 动画循环。
  - 烘焙失败时降级为渐变底且不渲染星层；SSR 输出空背景层以规避水合不一致。
  - Props 契约与装饰层无障碍语义保持不变。
- 公开契约（与隐藏验收测试对齐）：
  - `src/components/StarsBackground.tsx` 导出：`export type StarLayerConfig = { count: number; size: number; duration: number }`；`export function createStarLayerTexture(config: StarLayerConfig, seed: number): string | null`；默认导出 `StarsBackground({ speed = 1, className })`。
  - 烘焙：canvas 尺寸固定 2560×2000；`getContext("2d")` 返回 null 时返回 null；置 `fillStyle = "#FFF"`；使用确定性 mulberry32 种子算法（`a|=0; a=(a+0x6d2b79f5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296`），按 count 次以 `x=Math.floor(rand()*2560)`、`y=Math.floor(rand()*2000)` 调用 `fillRect(x, y, config.size, config.size)`；最后返回 `canvas.toDataURL("image/png")`。
  - 三层配置 `LAYERS = [{count:700,size:1,duration:50},{count:200,size:2,duration:100},{count:100,size:3,duration:150}]`，`BASE_SEED = 0x5f3759df`，第 i 层种子为 `BASE_SEED + i`。
  - 渲染结构：根节点 `data-testid="stars-sky"`、`aria-hidden="true"`，类含 `stars-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden`；每层渲染一个带 `data-star-layer` 的节点（共 3）和两组 `.stars-layer` 本体/副本节点（共 6），同层 backgroundImage 均为 `url("<dataURL>")`，animationDuration=`${duration/speed}s`，内容尺寸 2560×2000，副本 top 2000px。
  - 失败/SSR：getContext 失败时该层不渲染星层但根节点仍在；SSR 输出空背景层（不渲染 .stars-layer）。
  - `src/app/globals.css` 保留 `@media (prefers-reduced-motion: reduce)` 下 `.stars-layer { animation: none }` 规则。
- 交付：修复输入卡顿问题，并为新渲染产物补充/通过单元测试。

- 基线提交：d0418617670a391b4c9b74771d9a3767d4c0e5f5
