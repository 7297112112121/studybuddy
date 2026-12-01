/**
 * 日程页布局骨架(灰盒草稿,子页内容区上下文):
 * 1、页面标题行(56px)
 * 2、周视图(左 2/3 占余高,翻页/今天控件由卡片头部承载,不另设工具栏区)
 * 3.1、迷你月历 / 3.2、今日日程 / 3.3、未安排事项(右栏 1/3 三卡纵列)
 * 顶部导航栏与 AI 功能侧栏由全局应用壳(app-shell-layout)全局承接;
 * 外边距由壳的内容区承接,此处不设。
 */
export default function CalendarPageLayout() {
  return (
    <div className="flex min-h-[720px] flex-col gap-6 bg-white">
      <div className="flex h-14 shrink-0 items-center justify-center bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">1、页面标题行</span>
      </div>
      <div className="flex min-h-[560px] flex-1 gap-6">
        <div className="flex min-w-0 flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">2、周视图</span>
        </div>
        <div className="flex w-1/3 flex-col gap-6">
          <div className="flex min-h-0 flex-[2] items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">3.1、迷你月历</span>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">3.2、今日日程</span>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">3.3、未安排事项</span>
          </div>
        </div>
      </div>
    </div>
  );
}
