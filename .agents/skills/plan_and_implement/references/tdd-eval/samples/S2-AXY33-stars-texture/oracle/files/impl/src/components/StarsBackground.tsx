"use client";

/**
 * 深空星点背景(全站品牌视觉,根布局挂载)。
 *
 * 渲染形态:星点确定性烘焙为纹理(background-image),纹理层走纯 transform
 * 循环——动画帧由合成器驱动,不占主线程;SSR 输出空背景层,客户端烘焙后
 * 上屏,DOM 结构两侧一致,规避水合不一致。
 *
 * 无限循环原理不变:每层本体 top-0、副本 top-2000px,容器动画
 * translateY(-2000px) 后副本恰接替本体,重置无缝。
 * prefers-reduced-motion 下停止漂移,保留静态星点(globals.css)。
 */
import { useEffect, useState } from "react";

import { cn } from "cn";

/** 星层配置:星点数量、星点尺寸、基础漂移时长(秒)。 */
export type StarLayerConfig = {
  count: number;
  size: number;
  duration: number;
};

/** 横向铺星的最大 x(px);纵向跨度固定 2000(与循环位移一致)。 */
const SKY_WIDTH = 2560;
const LOOP_HEIGHT = 2000;

/** 星点颜色:白(配色走 aurora 体系,氛围渐变在 .stars-sky)。 */
const STAR_COLOR = "#FFF";

/** 三层视差种子基值;每层独立种子,烘焙逐位一致的前提。 */
const BASE_SEED = 0x5f3759df;

/** 三层视差:星点数量、尺寸与基础漂移时长逐层递增制造纵深。 */
const LAYERS = [
  { count: 700, size: 1, duration: 50 },
  { count: 200, size: 2, duration: 100 },
  { count: 100, size: 3, duration: 150 },
] satisfies StarLayerConfig[];

type StarsBackgroundProps = {
  /** 漂移速度倍率,越高越快(时长反比缩放)。 */
  speed?: number;
  className?: string;
};

/** mulberry32 种子随机:确定性输出,烘焙逐位一致的前提。 */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 烘焙单层星点纹理:同配置与种子产出逐位一致(白星点铺满
 * SKY_WIDTH × LOOP_HEIGHT);Canvas 上下文不可用等失败返回 null,
 * 调用方降级为不渲染该层,不重试。
 */
export function createStarLayerTexture(
  config: StarLayerConfig,
  seed: number,
): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = SKY_WIDTH;
  canvas.height = LOOP_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const rand = mulberry32(seed);
  context.fillStyle = STAR_COLOR;
  for (let i = 0; i < config.count; i++) {
    const x = Math.floor(rand() * SKY_WIDTH);
    const y = Math.floor(rand() * LOOP_HEIGHT);
    context.fillRect(x, y, config.size, config.size);
  }
  return canvas.toDataURL("image/png");
}

export default function StarsBackground({
  speed = 1,
  className,
}: StarsBackgroundProps) {
  // 每层纹理地址;null 表示该层烘焙失败(降级不渲染该组星层)
  const [textures, setTextures] = useState<(string | null)[]>([]);

  useEffect(() => {
    if (textures.length > 0) return;
    // 客户端唯一一次确定性烘焙:SSR 侧无 canvas,必须晚于水合执行
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTextures(
      LAYERS.map((layer, index) =>
        createStarLayerTexture(layer, BASE_SEED + index),
      ),
    );
    // Stryker disable next-line ArrayDeclaration:textures 首次烘焙后引用恒定,
    // 空依赖与 [textures] 在守卫早退下行为等效(等效变异)
  }, [textures]);

  return (
    <div
      aria-hidden="true"
      data-testid="stars-sky"
      className={cn(
        "stars-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden",
        className,
      )}
    >
      {LAYERS.map((layer, index) => {
        const texture = textures[index];
        if (!texture) return null;
        return (
          <div key={layer.size} className="absolute left-0 top-0">
            <div
              data-star-layer
              className="stars-layer"
              style={{
                width: SKY_WIDTH,
                height: LOOP_HEIGHT,
                backgroundImage: `url("${texture}")`,
                animationDuration: `${layer.duration / speed}s`,
              }}
            />
            <div
              className="stars-layer"
              style={{
                width: SKY_WIDTH,
                height: LOOP_HEIGHT,
                top: LOOP_HEIGHT,
                backgroundImage: `url("${texture}")`,
                animationDuration: `${layer.duration / speed}s`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
