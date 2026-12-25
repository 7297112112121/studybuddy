"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { ROUTES } from "@/config/routes";
import { authClient } from "@/feature/auth/infrastructure/better-auth.client";
import { Button } from "@/components/ui/button";

export default function AuthSignOutButton() {
  const router = useRouter();
  const t = useTranslations("auth.actions");

  async function handleSignOut(): Promise<void> {
    try {
      await authClient.signOut();
    } catch {
      // 失败形态之二是真 reject（网络层异常）：吞掉异常，统一走 finally 强制跳转
    } finally {
      router.replace(ROUTES.login);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void handleSignOut()}
    >
      {t("signOut")}
    </Button>
  );
}
