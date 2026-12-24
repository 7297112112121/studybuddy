"use client";

/**
 * 登录/注册页客户端组合层:注册走自有注册端点(BR-04 上限由后端归一),
 * 登录走 Better Auth /sign-in/username;成功后进入列表页。
 */
import { useState } from "react";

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
    <main>
      <h1>{mode === "login" ? "登录" : "注册"}</h1>
      <form onSubmit={handleSubmit}>
        <label>
          账户名
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label>
          密码
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
          />
        </label>
        {errorMessage ? <p role="alert">{errorMessage}</p> : null}
        <button type="submit" disabled={submitting}>
          {mode === "login" ? "登录" : "注册"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => setMode(mode === "login" ? "register" : "login")}
      >
        {mode === "login" ? "没有账号?去注册" : "已有账号?去登录"}
      </button>
    </main>
  );
}
