"use client";

/**
 * 课表创建组合层(AXY-63):「上传 PDF 课表 / 手动输入」两种创建方式切换,
 * 方式表单字段态与写链各自挂载。
 */
import { useTranslations } from "next-intl";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import TimetableManualForm from "./TimetableManualForm";
import TimetablePdfUploadForm from "./TimetablePdfUploadForm";

type TimetableCreateFormProps = {
  onSaved?: () => void;
};

export default function TimetableCreateForm({
  onSaved,
}: TimetableCreateFormProps) {
  const t = useTranslations("calendar");

  return (
    <Tabs defaultValue="pdf" className="gap-3">
      <TabsList className="w-full">
        <TabsTrigger value="pdf">{t("timetable.methodPdf")}</TabsTrigger>
        <TabsTrigger value="manual">{t("timetable.methodManual")}</TabsTrigger>
      </TabsList>
      <TabsContent value="pdf">
        <TimetablePdfUploadForm onSaved={onSaved} />
      </TabsContent>
      <TabsContent value="manual">
        <TimetableManualForm onSaved={onSaved} />
      </TabsContent>
    </Tabs>
  );
}
