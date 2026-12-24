"use client";

/**
 * 登录/注册页客户端组合层(UI-5):注册走自有注册端点(BR-04 上限由后端
 * 归一),登录走 Better Auth /sign-in/username;成功后进入列表页。
 * 布局为单栏居中型,glass-card 承载深空暗色主题(ADR-0027)。
 */
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

type Mode = "login" | "register";

export function LoginPageClient() {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const body = (await response.json()) as {
          ok: boolean;
          error?: string;
          fieldErrors?: Record<string, string>;
        };
        if (!body.ok) {
          setErrorMessage(body.fieldErrors?.username ?? body.error ?? null);
          return;
        }
      }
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
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "login" ? "登录以继续" : "创建新账户"}
          </p>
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
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
            />
          </div>
          {errorMessage ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" disabled={submitting} className="mt-2 w-full">
            {submitting
              ? mode === "login"
                ? "登录中…"
                : "注册中…"
              : mode === "login"
                ? "登录"
                : "注册"}
          </Button>
        </form>
        <button
          type="button"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
          className="mt-4 w-full text-center text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          {mode === "login" ? "没有账号?去注册" : "已有账号?去登录"}
        </button>
      </div>
    </main>
  );
}
