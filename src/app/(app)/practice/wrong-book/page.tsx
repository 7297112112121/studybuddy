/**
 * /practice/wrong-book 薄壳(AXY-47 错题本):零业务逻辑、零服务端数据读,
 * 仅渲染错题本客户端组合层;守卫继承 (app)/layout 客户端会话守卫。
 */
import { PracticeWrongBookClient } from "@/feature/practice";

export const instant = false;

export default function WrongBookPage() {
  return <PracticeWrongBookClient />;
}
