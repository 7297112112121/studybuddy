/**
 * Agent 配置管理页(/admin):管理面板容器;面板取数与状态接线归客户端
 * 边界组件(管理面板状态机归 store,骨架步接线)。
 */
import AdminAgentsClient from "@/feature/admin/presentation/components/AdminAgentsClient";

export default function AdminAgentsPage() {
  return (
    <div className="h-full p-4">
      <AdminAgentsClient />
    </div>
  );
}
