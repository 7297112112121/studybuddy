/**
 * 极光候选变体(AXY-48 自 feature/auth 迁入全局背景体系,原为登录页
 * 专属覆盖层):挂于共享承载的彩色光斑 + 网格纱装饰层,纯装饰,不参与
 * 交互与可访问性树;根容器与星点候选同挂 .stars-sky 渐变底(共享视觉
 * 语言,BR-02),无动画节点(reduce-motion 下本即静止,BR-06)。
 */
export default function AuroraBackground() {
  return (
    <div
      aria-hidden="true"
      data-testid="aurora-sky"
      className="stars-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -top-40 -left-32 size-[28rem] rounded-full bg-aurora-aqua/30 blur-3xl" />
      <div className="absolute top-1/4 right-1/3 size-96 rounded-full bg-aurora-indigo/30 blur-3xl" />
      <div className="absolute -bottom-44 -right-24 size-[30rem] rounded-full bg-aurora-magenta/25 blur-3xl" />
      <div className="absolute bottom-1/4 left-1/4 size-72 rounded-full bg-aurora-indigo-deep/40 blur-3xl" />
      <div className="absolute top-1/2 -left-16 size-80 rounded-full bg-aurora-magenta-deep/20 blur-3xl" />
      <div className="aurora-veil absolute inset-0" />
      <div className="absolute inset-0 bg-aurora-ink/30" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,var(--aurora-ink)_100%)]" />
    </div>
  );
}
