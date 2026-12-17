/**
 * 练习页布局骨架(AXY-45 客观题练习,方案 B 左右分栏导航型)。
 * 灰盒仅表达区域位置与相对比例:主区(题卡/反馈/操作)约 2/3,
 * 侧栏(进度/导航)约 1/3;不含任何真实组件与文案。
 */
export default function PracticePageLayout() {
  return (
    <div className="flex min-h-screen items-stretch gap-6 bg-white p-6">
      {/* 主区 ~67%:单题卡 + 判定反馈区 + 操作行 */}
      <div className="flex flex-[2] flex-col gap-6">
        <div className="flex min-h-[420px] flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-semibold text-white">1、单题卡(题干与作答区)</span>
        </div>
        <div className="flex h-32 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-semibold text-white">2、判定反馈区(对错与正确答案)</span>
        </div>
        <div className="flex h-16 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-semibold text-white">3、操作行(跳过本题 / 提交作答)</span>
        </div>
      </div>
      {/* 侧栏 ~33%:进度统计 + 题目导航列表 */}
      <aside className="flex flex-1 flex-col gap-6">
        <div className="flex h-24 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-semibold text-white">4、进度统计</span>
        </div>
        <div className="flex flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-lg font-semibold text-white">5、题目导航列表</span>
        </div>
      </aside>
    </div>
  );
}
