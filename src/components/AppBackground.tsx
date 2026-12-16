/**
 * 全站背景统一承载(AXY-48 背景体系共享机制,路径 A):按候选标识挂接
 * 候选变体,全站唯一挂载点在根布局;默认候选取构建期常量(src/config/
 * background),AXY-49 接入时由配置承载取值,候选键与本组件挂接口不变。
 *
 * 共享视觉语言(BR-02):两候选根容器同挂 .stars-sky 渐变底、aria-hidden、
 * 不拦截指针、fixed -z-10——差异仅限候选装饰层本体。
 */
import {
  DEFAULT_BACKGROUND_CANDIDATE,
  type BackgroundCandidate,
} from "@/config/background";

import AuroraBackground from "./AuroraBackground";
import StarsBackground from "./StarsBackground";

type AppBackgroundProps = {
  /** 背景候选业务键;缺省取全站默认候选(构建期常量)。 */
  candidate?: BackgroundCandidate;
};

export default function AppBackground({
  candidate = DEFAULT_BACKGROUND_CANDIDATE,
}: AppBackgroundProps) {
  if (candidate === "aurora") {
    return <AuroraBackground />;
  }
  return <StarsBackground />;
}
