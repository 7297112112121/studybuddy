/**
 * 课表 PDF 上传端点(AXY-63):POST JSON(第 1 周周一同 data URL),
 * 单次请求内校验→提取→解析→全部校验→单事务批量写入,失败整份不写。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { importTimetableCoursesFromPdf } from "@/feature/calendar/application/usecases/timetable-service";
import { timetablePdfUploadInputSchema } from "@/feature/calendar/validation";

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    timetablePdfUploadInputSchema,
    (userId, input) => importTimetableCoursesFromPdf(userId, input),
  );
  return respondWith(result);
}
