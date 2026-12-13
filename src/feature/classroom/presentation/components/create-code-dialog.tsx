"use client";

/**
 * 新建代码对话框:命名输入与确认/取消呈现。提交门(trim/长度)、outcome
 * 分流与防重复提交编排归实现期接线(经 onSubmit 回调注入 store 编排)。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** 新建编排 outcome(outcome 类型单一来源随 store 落盘对齐)。 */
type CreateCodeOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; retryable?: boolean };

type CreateCodeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => Promise<CreateCodeOutcome>;
};

export function CreateCodeDialog({
  open,
  onOpenChange,
  onSubmit,
}: CreateCodeDialogProps) {
  const t = useTranslations("classroom");
  const [name, setName] = useState("");
  const [fieldError] = useState<string | null>(null);
  const [retryable] = useState(false);

  function handleConfirm() {
    void onSubmit(name);
  }

  function handleCancel() {
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="create-code-dialog" className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle data-testid="create-code-title">
            {t("createDialog.title")}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label
            data-testid="create-code-name-label"
            htmlFor="create-code-name"
          >
            {t("createDialog.nameLabel")}
          </Label>
          <Input
            id="create-code-name"
            data-testid="create-code-name-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {fieldError ? (
            <p
              data-testid="create-code-name-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {fieldError}
            </p>
          ) : null}
          {retryable ? (
            <p
              data-testid="create-code-retry-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {t("createDialog.errorRetryable")}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            data-testid="create-code-cancel"
            onClick={handleCancel}
          >
            {t("createDialog.cancel")}
          </Button>
          <Button
            type="button"
            data-testid="create-code-confirm"
            onClick={handleConfirm}
          >
            {t("createDialog.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
