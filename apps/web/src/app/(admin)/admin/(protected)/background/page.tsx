/**
 * 页面背景管理页(/admin/background):管理面板容器;面板取数与状态接线
 * 归客户端边界组件(配置状态机归持有层,骨架步接线)。
 */
import BackgroundConfigPanel from "@/feature/site-background/presentation/components/BackgroundConfigPanel";

export default function AdminBackgroundPage() {
  return (
    <div className="h-full p-4">
      <BackgroundConfigPanel />
    </div>
  );
}
