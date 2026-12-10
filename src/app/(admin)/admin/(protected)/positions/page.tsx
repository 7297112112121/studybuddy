/**
 * 职位管理页(/admin/positions):平台职位容器;取数与状态接线归客户端
 * 边界组件(管理面板状态机归 store)。
 */
import AdminPositionsClient from "@/feature/admin/presentation/components/AdminPositionsClient";

export default function AdminPositionsPage() {
  return (
    <div className="h-full p-4">
      <AdminPositionsClient />
    </div>
  );
}
