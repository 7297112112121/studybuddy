/**
 * /login 薄壳:零业务逻辑,UI 与数据下沉客户端组合层;
 * 注册/登录态语义归 LoginPageClient(组件实装)。
 */
import { LoginPageClient } from "@/feature/auth/presentation/components/LoginPageClient";

export const instant = false;

export default function LoginPage() {
  return <LoginPageClient />;
}
