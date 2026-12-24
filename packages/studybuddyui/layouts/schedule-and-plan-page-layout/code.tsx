/**
 * 日程与计划页布局骨架(灰盒草稿,子页内容区上下文):
 * 1、页面标题行(56px)
 * 2、视图切换段(48px 通栏,日历视图↔计划视图切换,当前项高亮)
 * 3、日历视图区(与 4 互斥呈现,原日程页双栏结构原样):
 *    3.1、周视图(左 2/3 占余高) / 3.2、迷你月历 / 3.3、今日日程 / 3.4、未安排事项(右栏 1/3 三卡纵列)
 * 4、计划视图区(与 3 互斥呈现):
 *    4.1、计划切换器与操作区(48px 通栏,左计划切换、右主操作)
 *    4.2、线性时间轴(全宽占余高,成员按时间先后一屏纵览)
 * 顶部导航栏与 AI 功能侧栏由全局应用壳(app-shell-layout)全局承接;
 * 外边距由壳的内容区承接,此处不设。
 */
export default function ScheduleAndPlanPageLayout() {
  return (
    <div className="flex min-h-[720px] flex-col gap-6 bg-white">
      <div className="flex h-14 shrink-0 items-center justify-center bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">1、页面标题行</span>
      </div>
      <div className="flex h-12 shrink-0 items-center justify-center bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">
          2、视图切换段（日历 | 计划）
        </span>
      </div>
      <div className="flex min-h-[560px] flex-1 flex-col gap-6">
        <div className="flex min-h-[480px] flex-1 gap-6">
          <div className="flex min-w-0 flex-1 items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">
              3.1、周视图（左 2/3）
            </span>
          </div>
          <div className="flex w-1/3 flex-col gap-6">
            <div className="flex min-h-0 flex-[2] items-center justify-center bg-[#D9D9D9]">
              <span className="text-sm font-medium text-white">
                3.2、迷你月历
              </span>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[#D9D9D9]">
              <span className="text-sm font-medium text-white">
                3.3、今日日程
              </span>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[#D9D9D9]">
              <span className="text-sm font-medium text-white">
                3.4、未安排事项
              </span>
            </div>
          </div>
        </div>
        <div className="flex min-h-[480px] flex-1 flex-col gap-6">
          <div className="flex h-12 shrink-0 items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">
              4.1、计划切换器与操作区（左切换 | 右操作）
            </span>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-center bg-[#D9D9D9]">
            <span className="text-sm font-medium text-white">
              4.2、线性时间轴（全宽，一屏纵览）
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
