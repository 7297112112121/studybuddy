import "@testing-library/jest-dom/vitest";

/**
 * 组件测试环境补齐：radix-ui 部分组件（Switch 的 useSize 等）依赖
 * ResizeObserver，jsdom 未实现——注入最小桩仅满足挂载，不断言观察行为。
 */
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver ??=
  ResizeObserverStub as unknown as typeof ResizeObserver;
