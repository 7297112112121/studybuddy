"use client";

/**
 * 登录页客户端组合层(UI-5):登录走 Better Auth /sign-in/username,成功后
 * 进入列表页。注册面已收敛——根管理员经环境变量注入(FIX-22),无注册入口。
 * 布局为单栏居中型,glass-card 承载深空暗色主题(ADR-0027)。
 */
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

export function LoginPageClient() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const result = await authClient.signIn.username({ username, password });
      if (result.error) {
        setErrorMessage("登录失败,请核对账户名与密码");
        return;
      }
      window.location.href = "/";
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="glass-card w-full max-w-sm rounded-2xl border border-border p-8">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-semibold">项目管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">登录以继续</p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="username">账户名</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" disabled={submitting} className="mt-2 w-full">
            {submitting ? "登录中…" : "登录"}
          </Button>
        </form>
      </div>
    </main>
  );
}
