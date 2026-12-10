/**
 * 模型配置管理页(/admin/model-configs):平台模型配置容器;取数与状态
 * 接线归客户端边界组件(管理面板状态机归 store)。
 */
import AdminModelConfigsClient from "@/feature/admin/presentation/components/AdminModelConfigsClient";

export default function AdminModelConfigsPage() {
  return (
    <div className="h-full p-4">
      <AdminModelConfigsClient />
    </div>
  );
}
