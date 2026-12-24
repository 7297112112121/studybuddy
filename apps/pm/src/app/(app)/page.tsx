/**
 * /(app) 根路径=列表页薄壳:零业务逻辑、零服务端数据读,UI 与数据
 * 全部下沉客户端组合层与 store(对齐 /calendar 薄壳惯例)。
 */
import { ContentListPageClient } from "@/feature/content";

export const instant = false;

export default function ContentListPage() {
  return <ContentListPageClient />;
}
