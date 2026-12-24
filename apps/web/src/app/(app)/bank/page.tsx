/**
 * /bank 薄壳:零业务逻辑、零服务端数据读,UI 与数据全部下沉客户端组合层
 * 与 store;守卫继承 (app)/layout 客户端会话守卫。
 */
import { BankPageClient } from "@/feature/bank";

export const instant = false;

export default function BankPage() {
  return <BankPageClient />;
}
