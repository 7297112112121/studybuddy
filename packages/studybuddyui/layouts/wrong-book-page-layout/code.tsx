/**
 * 错题本页布局骨架(AXY-47,方案 B 左右分栏型):
 * 1、页头(64px) / 2、薄弱点分布区(4 列≈33% 侧栏) / 3、错题清单区(8 列≈67% 主区,含分页)。
 * 灰盒仅示意区域位置与相对比例,间距按 8 点栅格(区块间 32px、栏间 24px)。
 */

export default function WrongBookPageLayout() {
  return (
    <div className="mx-auto flex min-h-[720px] w-full max-w-[1392px] flex-col gap-8 bg-white p-6">
      {/* 1、页头 */}
      <div className="flex h-16 shrink-0 items-center justify-center rounded bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">1、页头</span>
      </div>

      <div className="flex flex-1 gap-6">
        {/* 2、薄弱点分布区 */}
        <div className="flex w-1/3 items-start justify-center rounded bg-[#D9D9D9] pt-24">
          <span className="text-sm font-medium text-white">2、薄弱点分布区</span>
        </div>

        {/* 3、错题清单区(含分页) */}
        <div className="flex flex-1 items-start justify-center rounded bg-[#D9D9D9] pt-16">
          <span className="text-sm font-medium text-white">3、错题清单区</span>
        </div>
      </div>
    </div>
  );
}
