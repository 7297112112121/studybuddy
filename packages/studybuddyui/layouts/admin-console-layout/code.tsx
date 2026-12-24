/**
 * 经典管理员布局骨架:左侧 240px 全高导航侧栏(标识区与菜单区上下嵌套,
 * 标识区与右侧顶栏同高 64px 对齐),右侧内容区上 64px 顶栏、下内容区。
 * 灰盒只表达布局区域与相对比例,不产出具体组件。
 */
export default function AdminConsoleLayout() {
  return (
    <div className="flex min-h-screen gap-2 bg-white p-2">
      <aside className="flex h-[calc(100vh-16px)] w-[240px] shrink-0 flex-col gap-2">
        <div className="flex h-16 shrink-0 items-center justify-center bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">1、侧栏标识区</span>
        </div>
        <div className="flex flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">2、侧栏菜单区</span>
        </div>
      </aside>
      <div className="flex h-[calc(100vh-16px)] min-w-0 flex-1 flex-col gap-2">
        <div className="flex h-16 shrink-0 items-center justify-center bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">3、顶栏</span>
        </div>
        <div className="flex flex-1 items-center justify-center bg-[#D9D9D9]">
          <span className="text-sm font-medium text-white">4、内容区</span>
        </div>
      </div>
    </div>
  );
}
