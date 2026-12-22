/**
 * AI 观测管理页(/admin/observability):模型调用完整上下文查看入口;
 * 取数与状态接线归客户端边界组件。
 */
import ObservabilityPageClient from "@/feature/observability/presentation/components/ObservabilityPageClient";

export default function AdminObservabilityPage() {
  return (
    <div className="h-full p-4">
      <ObservabilityPageClient />
    </div>
  );
}
