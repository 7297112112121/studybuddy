/**
 * 批改业务绑定页(/admin/grading-binding):管理员单行绑定配置容器;
 * 取数与状态接线归 GradingBindingSection 客户端边界(自带 store 装载)。
 */
import GradingBindingSection from "@/feature/agent-publish/presentation/components/GradingBindingSection";

export default function AdminGradingBindingPage() {
  return (
    <div className="h-full p-4">
      <div className="h-full overflow-y-auto rounded-xl border border-border bg-card">
        <GradingBindingSection />
      </div>
    </div>
  );
}
