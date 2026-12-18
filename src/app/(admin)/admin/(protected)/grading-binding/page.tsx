/**
 * 业务分配页(/admin/grading-binding):业务→agent 绑定分配容器;
 * 三栏组合(业务列表/业务简介/agent 清单)与取数接线归
 * BusinessAssignPanel 客户端边界(自带 store 装载)。
 */
import BusinessAssignPanel from "@/feature/agent-publish/presentation/components/BusinessAssignPanel";

export default function AdminGradingBindingPage() {
  return (
    <div className="h-full p-4">
      <div className="h-full overflow-hidden rounded-xl border border-border bg-card">
        <BusinessAssignPanel />
      </div>
    </div>
  );
}
