/**
 * /(app)/cli-token 页薄壳:零业务逻辑、零服务端数据读,UI 与数据
 * 全部下沉客户端组合层(对齐 /(app) 根页薄壳惯例)。
 */
import { CliTokenPageClient } from "@/feature/content";

export const instant = false;

export default function CliTokenPage() {
  return <CliTokenPageClient />;
}
