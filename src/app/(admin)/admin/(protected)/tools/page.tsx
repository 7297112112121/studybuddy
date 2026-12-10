/**
 * 工具管理页(/admin/tools):平台工具容器;取数与状态接线归客户端
 * 边界组件(管理面板状态机归 store)。
 */
import AdminToolsClient from "@/feature/admin/presentation/components/AdminToolsClient";

export default function AdminToolsPage() {
  return (
    <div className="h-full p-4">
      <AdminToolsClient />
    </div>
  );
}
