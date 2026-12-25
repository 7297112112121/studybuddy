import AuthCard from "@/feature/auth/presentation/components/AuthCard";

// 会话表单页无即时导航价值,退出 Cache Components 即时导航校验(calendar 页先例)
export const instant = false;

export default function RegisterPage() {
  return <AuthCard initialView="register" />;
}
