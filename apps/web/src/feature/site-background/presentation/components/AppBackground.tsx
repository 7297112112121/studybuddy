/**
 * 全站背景统一承载(AXY-48 背景体系共享机制,路径 A):按候选标识挂接
 * 候选变体,全站唯一挂载点在根布局;默认候选取构建期常量(src/config/
 * background),管理员配置接入后由根布局传入运行时取值,候选键与本组件
 * 挂接口不变;动画开关经 data-animation 属性承载,静止规则与系统「减少
 * 动态效果」媒体查询并列叠加。
 *
 * 共享视觉语言(BR-02):深色两候选根容器同挂 .stars-sky 渐变底、aria-hidden、
 * 不拦截指针、fixed -z-10;水墨留白候选为浅色纸底(.ink-paper),仅装饰层
 * 本体差异;三候选共同遵守 aria-hidden、不拦截指针与 fixed -z-10 约定。
 */
import {
  DEFAULT_BACKGROUND_CANDIDATE,
  type BackgroundCandidate,
} from "@/config/background";

import AuroraBackground from "@/components/AuroraBackground";
import StarsBackground from "@/components/StarsBackground";
import WhiteArtBackground from "@/components/WhiteArtBackground";

type AppBackgroundProps = {
  /** 背景候选业务键;缺省取全站默认候选(构建期常量)。 */
  candidate?: BackgroundCandidate;
  /** 背景动画是否播放;关时根容器挂 data-animation="off" 静止规则。 */
  animationEnabled?: boolean;
};

function renderCandidate(candidate: BackgroundCandidate) {
  switch (candidate) {
    case "aurora":
      return <AuroraBackground />;
    case "white-art":
      return <WhiteArtBackground />;
    case "stars":
      return <StarsBackground />;
  }
}

export default function AppBackground({
  candidate = DEFAULT_BACKGROUND_CANDIDATE,
  animationEnabled = true,
}: AppBackgroundProps) {
  return (
    <div data-animation={animationEnabled ? "on" : "off"}>
      {renderCandidate(candidate)}
    </div>
  );
}
