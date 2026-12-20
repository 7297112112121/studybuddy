/**
 * usePlanFlowGeometry 测量 hook 测试:证有尺寸网格产出连接、容器/卡片零
 * 尺寸清空、ResizeObserver 回调经 rAF 合并重算、卸载取消挂起帧与条目数
 * 变化重建观察。
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  usePlanFlowGeometry,
  type PlanFlowConnector,
} from "@/feature/plan/presentation/components/usePlanFlowGeometry";

let containerWidth = 600;
let cardSize = { width: 100, height: 80 };
let rafQueue = new Map<number, FrameRequestCallback>();
let nextRafId = 1;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  callback: ResizeObserverCallback;
  observed: Element[] = [];
  disconnected = false;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.observed.push(target);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
}

function makeRect(
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");

beforeEach(() => {
  containerWidth = 600;
  cardSize = { width: 100, height: 80 };
  rafQueue = new Map();
  nextRafId = 1;
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = nextRafId++;
    rafQueue.set(id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    rafQueue.delete(id);
  });
  rectSpy.mockImplementation(function (this: HTMLElement) {
    if (this.dataset.flowContainer !== undefined) {
      return makeRect(0, 0, containerWidth, 400);
    }
    if (this.dataset.planFlowCard !== undefined) {
      const index = Number(this.dataset.cardIndex);
      const row = Math.floor(index / 4);
      const column = index % 4;
      return makeRect(column * 132, row * 112, cardSize.width, cardSize.height);
    }
    return makeRect(0, 0, 0, 0);
  });
});

afterEach(() => {
  cleanup();
  rectSpy.mockReset();
  vi.unstubAllGlobals();
});

function Harness({
  count,
  onConnectors,
}: {
  count: number;
  onConnectors: (connectors: PlanFlowConnector[]) => void;
}) {
  const { containerRef, connectors } = usePlanFlowGeometry(count);
  onConnectors(connectors);
  return (
    <div ref={containerRef} data-flow-container="">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} data-plan-flow-card="" data-card-index={index} />
      ))}
    </div>
  );
}

function flushFrame(): void {
  const callbacks = [...rafQueue.values()];
  rafQueue.clear();
  act(() => {
    for (const callback of callbacks) callback(0);
  });
}

describe("usePlanFlowGeometry:测量", () => {
  it("有尺寸网格 → 产出连接并观察容器与全部卡片", () => {
    let latest: PlanFlowConnector[] = [];
    render(
      <Harness
        count={5}
        onConnectors={(connectors) => {
          latest = connectors;
        }}
      />,
    );
    expect(latest).toHaveLength(4);
    expect(latest[3].kind).toBe("wrap");
    expect(FakeResizeObserver.instances[0].observed).toHaveLength(6);
  });

  it("容器零宽或无卡片 → 清空连接", () => {
    let latest: PlanFlowConnector[] = [];
    const onConnectors = (connectors: PlanFlowConnector[]) => {
      latest = connectors;
    };
    containerWidth = 0;
    render(<Harness count={2} onConnectors={onConnectors} />);
    expect(latest).toEqual([]);
    const view = render(<Harness count={0} onConnectors={onConnectors} />);
    expect(latest).toEqual([]);
    view.unmount();
  });

  it("卡片零尺寸 → 清空连接", () => {
    let latest: PlanFlowConnector[] = [];
    cardSize = { width: 0, height: 0 };
    render(
      <Harness
        count={2}
        onConnectors={(connectors) => {
          latest = connectors;
        }}
      />,
    );
    expect(latest).toEqual([]);
  });
});

describe("usePlanFlowGeometry:观察与重算", () => {
  it("尺寸变化 → ResizeObserver 回调经 rAF 合并重算", () => {
    let latest: PlanFlowConnector[] = [];
    render(
      <Harness
        count={2}
        onConnectors={(connectors) => {
          latest = connectors;
        }}
      />,
    );
    const observer = FakeResizeObserver.instances[0];
    act(() => {
      observer.callback([], observer as unknown as ResizeObserver);
      observer.callback([], observer as unknown as ResizeObserver);
    });
    expect(rafQueue.size).toBe(1);
    flushFrame();
    expect(latest).toHaveLength(1);
    expect(latest[0].kind).toBe("inline");
  });

  it("卸载 → 断开观察并取消挂起帧", () => {
    const view = render(<Harness count={2} onConnectors={() => {}} />);
    const observer = FakeResizeObserver.instances[0];
    act(() => {
      observer.callback([], observer as unknown as ResizeObserver);
    });
    expect(rafQueue.size).toBe(1);
    view.unmount();
    expect(observer.disconnected).toBe(true);
    expect(rafQueue.size).toBe(0);
  });

  it("条目数变化 → 断开旧观察重建新观察", () => {
    const view = render(<Harness count={2} onConnectors={() => {}} />);
    expect(FakeResizeObserver.instances).toHaveLength(1);
    view.rerender(<Harness count={3} onConnectors={() => {}} />);
    expect(FakeResizeObserver.instances).toHaveLength(2);
    expect(FakeResizeObserver.instances[0].disconnected).toBe(true);
    expect(FakeResizeObserver.instances[1].observed).toHaveLength(4);
  });
});
