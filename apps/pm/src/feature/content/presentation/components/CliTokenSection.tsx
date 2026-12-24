"use client";

/**
 * CLI 令牌区块(ITEM-3,D-11;UI-5 卡片化):列表页内嵌"CLI 令牌"管理入口。
 * 生成即覆盖旧值(D-06),明文仅展示一次(C-02);失败分支按错误码呈现
 * (UNAUTHORIZED → 登录引导)。
 */
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { requestIssueCliToken } from "../../requests";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 事件回调签名:签发成功回调携带一次性明文,由本区块内展示,不外传。 */
export type CliTokenSectionProps = {
  onIssued?: (token: string) => void;
};

/** 「CLI 令牌」区块:说明文案+生成按钮+一次性明文展示。 */
export function CliTokenSection(_props: CliTokenSectionProps) {
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleIssue(): Promise<void> {
    setNotice(null);
    setBusy(true);
    try {
      const { token } = await requestIssueCliToken();
      setIssuedToken(token);
      _props.onIssued?.(token);
    } catch (error) {
      const message = failureMessage(error);
      setNotice(
        message === "UNAUTHORIZED"
          ? "登录状态失效,请重新登录后再生成令牌。"
          : `生成失败:${message}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="text-base">CLI 令牌</CardTitle>
        <CardDescription>
          供本机 CLI(pull/commit)使用;重新生成即覆盖旧令牌,明文仅显示一次。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {notice ? (
          <Alert variant="destructive">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        ) : null}
        {issuedToken ? (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2"
          >
            <span className="text-sm text-muted-foreground">
              新令牌(仅本次显示,请立即复制):
            </span>
            <code className="break-all font-mono text-sm text-foreground">
              {issuedToken}
            </code>
          </div>
        ) : null}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleIssue()}
          >
            {busy ? "生成中…" : "生成令牌"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
