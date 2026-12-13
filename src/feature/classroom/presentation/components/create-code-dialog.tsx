"use client";

/**
 * 新建代码对话框:命名输入与确认/取消。提交门与 wire 契约同源
 * (createClassroomCodeInputSchema),不过不发请求、inline 呈现字段文案;
 * outcome 三分流(成功关闭/字段错误 inline/技术失败可重试),pending 期间
 * 防重复提交。
 */
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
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
import { createClassroomCodeInputSchema } from "@/feature/classroom/validation";
import type { CreateCodeOutcome } from "@/feature/classroom/presentation/store";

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
  const tRoot = useTranslations();
  const nameRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleConfirm() {
    if (pending) {
      return;
    }
    const gate = createClassroomCodeInputSchema.safeParse({
      name: nameRef.current?.value ?? "",
    });
    if (!gate.success) {
      flushSync(() => {
        setFieldError(gate.error.issues[0]?.message ?? null);
      });
      return;
    }
    flushSync(() => {
      setFieldError(null);
      setRetryable(false);
      setPending(true);
    });
    try {
      const outcome = await onSubmit(gate.data.name);
      if (outcome.ok) {
        onOpenChange(false);
        return;
      }
      const nameError = outcome.fieldErrors?.name;
      if (nameError) {
        flushSync(() => {
          setFieldError(nameError);
        });
        return;
      }
      flushSync(() => {
        setRetryable(true);
      });
    } finally {
      setPending(false);
    }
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
            ref={nameRef}
            id="create-code-name"
            data-testid="create-code-name-input"
          />
          {fieldError ? (
            <p
              data-testid="create-code-name-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {tRoot(fieldError)}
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
            disabled={pending}
            onClick={() => void handleConfirm()}
          >
            {pending ? t("createDialog.confirming") : t("createDialog.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
