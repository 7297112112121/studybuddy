/**
 * /(app)/numbering 页薄壳:零业务逻辑、零服务端数据读,UI 与数据
 * 全部下沉客户端组合层与 store(对齐 /(app) 根页薄壳惯例)。
 */
import { NumberingPageClient } from "@/feature/numbering";

export const instant = false;

export default function NumberingPage() {
  return <NumberingPageClient />;
}
