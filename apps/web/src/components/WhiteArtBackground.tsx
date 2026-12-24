/**
 * 水墨留白候选变体(UI-4):宣纸底 + 低透明度墨晕与淡墨笔触,纯静态装饰,
 * 不参与交互与可访问性树;中心大面积留白保证前景内容可读。
 * 浅色底不沿用 .stars-sky 深色共享渐变,自有 .ink-paper 纸底。
 */
export default function WhiteArtBackground() {
  return (
    <div
      aria-hidden="true"
      data-testid="white-art-sky"
      className="ink-paper pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -top-32 -left-24 size-[26rem] rounded-full bg-[#1f2328]/10 blur-3xl" />
      <div className="absolute -right-24 -bottom-40 size-[30rem] rounded-full bg-[#2b3036]/10 blur-3xl" />
      <div className="absolute top-1/3 -right-16 size-80 rounded-full bg-[#3a3f45]/8 blur-3xl" />
      <div className="absolute -left-20 bottom-1/4 size-72 rounded-full bg-[#2b3036]/8 blur-3xl" />
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path
          d="M-40 700 C 180 560, 320 640, 520 600 S 860 520, 1080 590 S 1320 640, 1500 560"
          stroke="#1f2328"
          strokeOpacity="0.12"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M-40 800 C 200 720, 420 760, 640 720 S 980 660, 1200 720 S 1400 740, 1500 700"
          stroke="#1f2328"
          strokeOpacity="0.08"
          strokeWidth="26"
          strokeLinecap="round"
        />
        <path
          d="M-20 180 C 160 140, 260 190, 420 150 S 700 90, 860 130"
          stroke="#1f2328"
          strokeOpacity="0.06"
          strokeWidth="10"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
