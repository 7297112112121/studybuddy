/**
 * StarsBackground 组件与纹理烘焙测试(全站深空星点背景,烘焙纹理 + transform 循环)。
 * 被测面:渲染结构契约、装饰层无障碍语义、烘焙确定性与失败降级;帧率/延迟量化归浏览器性能实测,不在此轨。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import StarsBackground, {
  createStarLayerTexture,
  type StarLayerConfig,
} from "@/components/StarsBackground";

// 桩态:录制型 canvas 2D 上下文,按调用序记录绘制操作供确定性比对
const opLogs: string[][] = [];

function createRecordingContext(): CanvasRenderingContext2D {
  const ops: string[] = [];
  opLogs.push(ops);
  const proxy = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (typeof prop === "symbol") return undefined;
        return (...args: unknown[]) => {
          ops.push(`${String(prop)}(${args.map(String).join(",")})`);
        };
      },
      set: (_target, prop, value) => {
        ops.push(`${String(prop)}=${String(value)}`);
        return true;
      },
    },
  );
  return proxy as unknown as CanvasRenderingContext2D;
}

function stubCanvasSuccess() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    createRecordingContext,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/png;base64,FAKE",
  );
}

function stubCanvasFailure() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
}

const LAYER_CONFIG: StarLayerConfig = { count: 10, size: 2, duration: 50 };
const BAKE_SEED = 0x5f3759df;

afterEach(() => {
  vi.restoreAllMocks();
  opLogs.length = 0;
  cleanup();
});

describe("StarsBackground(tests/unit/components/StarsBackground)", () => {
  it("① 默认渲染 3 组星层,本体/副本共 6 个纹理承载节点", () => {
    stubCanvasSuccess();
    const { container } = render(<StarsBackground />);

    expect(container.querySelectorAll("[data-star-layer]")).toHaveLength(3);
    expect(container.querySelectorAll(".stars-layer")).toHaveLength(6);
  });

  it("② 装饰层对辅助技术隐藏且不拦截指针", () => {
    stubCanvasSuccess();
    const { container } = render(<StarsBackground />);
    const sky = container.querySelector("[data-testid='stars-sky']");

    expect(sky?.getAttribute("aria-hidden")).toBe("true");
    expect(sky?.classList.contains("pointer-events-none")).toBe(true);
  });

  // 对齐锁定:漂移时长字面值,改动即有意变更,须同步本测试
  it("③ speed=2 时三层漂移时长反比减半为 25s/50s/75s", () => {
    stubCanvasSuccess();
    const { container } = render(<StarsBackground speed={2} />);
    const durations = [...container.querySelectorAll("[data-star-layer]")].map(
      (el) => (el as HTMLElement).style.animationDuration,
    );

    expect(durations).toEqual(["25s", "50s", "75s"]);
  });

  it("④ 同一配置与种子两次烘焙产出逐位一致的绘制序列", () => {
    stubCanvasSuccess();

    createStarLayerTexture(LAYER_CONFIG, BAKE_SEED);
    createStarLayerTexture(LAYER_CONFIG, BAKE_SEED);

    expect(opLogs).toHaveLength(2);
    expect(opLogs[0]).toEqual(opLogs[1]);
  });

  it("⑤ Canvas 上下文不可用时烘焙返回 null", () => {
    stubCanvasFailure();

    expect(createStarLayerTexture(LAYER_CONFIG, BAKE_SEED)).toBeNull();
  });

  it("⑥ 烘焙失败时背景降级:不渲染星层且渐变底仍在", () => {
    stubCanvasFailure();
    const { container } = render(<StarsBackground />);
    const sky = container.querySelector("[data-testid='stars-sky']");

    expect(container.querySelectorAll(".stars-layer")).toHaveLength(0);
    expect(sky).not.toBeNull();
  });

  // 对齐锁定:背景图字面值前缀,改动即有意变更,须同步本测试
  it("⑦ 烘焙成功后本体与副本纹理承载同源 dataURL 背景", () => {
    stubCanvasSuccess();
    const { container } = render(<StarsBackground />);
    const layers = [...container.querySelectorAll<HTMLElement>(".stars-layer")];
    const expectedBg = 'url("data:image/png;base64,FAKE")';

    expect(layers.every((el) => el.style.backgroundImage === expectedBg)).toBe(
      true,
    );
  });

  it("⑧ reduce-motion 静态降级声明存在于 globals.css", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );

    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]{0,200}\.stars-layer\s*\{[^}]*animation:\s*none/,
    );
  });
});
