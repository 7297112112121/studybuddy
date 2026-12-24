/**
 * 工作台页布局骨架(灰盒草稿,子页内容区上下文):
 * 1、页面标题行(56px)
 * 2、工作台承接区(占余高,AXY-12 正式设计替换)
 * 顶部导航栏/AI 伙伴/日历入口已由全局应用壳(app-shell-layout)全局承接,
 * 本骨架只表达子页内容区内部结构;外边距由壳的内容区承接,此处不设。
 */
export default function WorkbenchPageLayout() {
  return (
    <div className="flex min-h-[720px] flex-col gap-6 bg-white">
      <div className="flex h-14 shrink-0 items-center justify-center bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">1、页面标题行</span>
      </div>
      <div className="flex min-h-[560px] flex-1 items-center justify-center bg-[#D9D9D9]">
        <span className="text-sm font-medium text-white">2、工作台承接区</span>
      </div>
    </div>
  );
}
