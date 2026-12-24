"use client";

/**
 * 管理端登录表单(/admin/login):用户名密码提交与无权限拒绝提示;提交
 * 与角色判定回调归调用方,表单只管字段态与呈现。
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/config/routes";
import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

type AdminLoginFormProps = {
  /** 已登录但非管理员:渲染拒绝提示,不呈现可提交表单。 */
  forbidden: boolean;
};

export default function AdminLoginForm(props: AdminLoginFormProps) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState(false);

  // 登录成功统一送 /admin:角色权威判定归守卫(Server),非管理员被守卫
  // 送回本页并呈现拒绝提示,客户端不持角色判定。
  const handleSubmit = async (input: {
    username: string;
    password: string;
  }) => {
    const { error } = await authClient.signIn.username({
      username: input.username,
      password: input.password,
    });
    if (error != null) {
      setInvalid(true);
      return;
    }
    router.replace(ROUTES.admin);
  };

  return (
    <div className="flex flex-col gap-4">
      {props.forbidden && (
        <Alert variant="destructive">{t("login.forbidden")}</Alert>
      )}
      {!props.forbidden && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit({ username, password });
          }}
        >
          {invalid && <Alert variant="destructive">{t("login.invalid")}</Alert>}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-username">{t("login.username")}</Label>
            <Input
              id="admin-username"
              type="text"
              autoComplete="username"
              placeholder={t("login.usernamePlaceholder")}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-10 rounded-lg bg-muted/60 focus-visible:border-primary focus-visible:ring-ring"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-password">{t("login.password")}</Label>
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              placeholder={t("login.passwordPlaceholder")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-10 rounded-lg bg-muted/60 focus-visible:border-primary focus-visible:ring-ring"
            />
          </div>
          <Button type="submit" className="h-10 rounded-lg">
            {t("login.submit")}
          </Button>
        </form>
      )}
    </div>
  );
}
