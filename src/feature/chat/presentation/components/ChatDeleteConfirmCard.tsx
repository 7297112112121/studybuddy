"use client";

import { useTranslations } from "next-intl";

import RoleConfirmCard from "./RoleConfirmCard";

type ChatDeleteConfirmCardKind = "calendar" | "plan" | "classroom";

type ChatDeleteConfirmCardProps = {
  kind: ChatDeleteConfirmCardKind;
  requestId: string;
  nameValue: string;
  actionError: string | null;
  submitting: boolean;
  onConfirmDelete: (requestId: string, confirmedNotice: string) => void;
  onCancelDelete: (requestId: string, cancelNotice: string) => void;
};

const LABEL_KEYS = {
  calendar: {
    title: "confirmCard.title",
    nameLabel: "confirmCard.nameLabel",
    confirmedNotice: "confirmCard.confirmedNotice",
    cancelNotice: "confirmCard.cancelNotice",
  },
  plan: {
    title: "confirmCardPlan.title",
    nameLabel: "confirmCardPlan.nameLabel",
    confirmedNotice: "confirmCardPlan.confirmedNotice",
    cancelNotice: "confirmCardPlan.cancelNotice",
  },
  classroom: {
    title: "confirmCardClassroom.title",
    nameLabel: "confirmCardClassroom.nameLabel",
    confirmedNotice: "confirmCardClassroom.confirmedNotice",
    cancelNotice: "confirmCardClassroom.cancelNotice",
  },
} as const;

export default function ChatDeleteConfirmCard({
  kind,
  requestId,
  nameValue,
  actionError,
  submitting,
  onConfirmDelete,
  onCancelDelete,
}: ChatDeleteConfirmCardProps) {
  const t = useTranslations("chat");
  const keys = LABEL_KEYS[kind];

  return (
    <RoleConfirmCard
      title={t(keys.title)}
      variant="destructive"
      nameLabel={t(keys.nameLabel)}
      nameValue={nameValue}
      nameMaxLength={50}
      contentLabel={t("confirmCard.contentLabel")}
      contentValue=""
      actionError={actionError}
      submitting={submitting}
      confirmText={t("confirmCard.confirm")}
      cancelText={t("confirmCard.cancel")}
      onConfirm={() => onConfirmDelete(requestId, t(keys.confirmedNotice))}
      onCancel={() => onCancelDelete(requestId, t(keys.cancelNotice))}
    />
  );
}
