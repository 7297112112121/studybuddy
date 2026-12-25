"use client";

/**
 * 我的账户子页客户端组件(ITEM-5 追加):账户信息展示与退出登录;
 * 身份由服务端页注入(不自取,沿 AppTopbar 语义);退出吞掉 reject
 * 强制跳登录页(与 apps/web AdminTopbar 同形)。
 */
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { authClient } from "../../infrastructure/better-auth.client";

type AccountPanelProps = {
  username: string;
};

export function AccountPanel({ username }: AccountPanelProps) {
  const router = useRouter();

  const handleSignOut = () => {
    void authClient
      .signOut()
      .catch(() => {})
      .finally(() => {
        router.replace("/login");
      });
  };

  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      <h1 className="text-xl font-semibold">我的账户</h1>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>账户信息</CardTitle>
          <CardDescription>当前登录身份与退出入口。</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">账户名</span>
            <span className="text-sm font-medium">{username}</span>
          </div>
          <Button type="button" variant="outline" onClick={handleSignOut}>
            退出登录
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
