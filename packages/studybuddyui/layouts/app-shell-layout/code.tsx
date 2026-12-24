/**
 * 全局应用壳(app-shell-layout)布局骨架:
 * 外层左右两栏——左栏(9 列,75%)自上而下为顶部导航栏(64px)与子页内容区
 * (占余高),右栏(3 列)为 AI 功能侧栏(定宽 360px,全高常驻,与导航栏
 * 同排通顶)。灰盒只表达区域位置与相对比例。
 */
export default function AppShellLayout() {
  return (
    <div className="flex min-h-[720px] w-full gap-6 bg-white p-6">
      {/* 左栏:顶部导航栏 + 子页内容区 */}
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex h-16 shrink-0 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-medium text-white">1、顶部导航栏</span>
        </div>
        <div className="flex min-h-[560px] flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-medium text-white">3、子页内容区</span>
        </div>
      </div>
      {/* 右栏:AI 功能侧栏(全高常驻) */}
      <div className="flex w-[360px] shrink-0 items-center justify-center bg-[#D9D9D9]">
        <span className="text-lg font-medium text-white">2、AI 功能侧栏</span>
      </div>
    </div>
  );
}
