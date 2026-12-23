/**
 * 课表课程集合端点(AXY-63):
 * - GET ?week= 周一锚点读该周课程日程视图(与既有条目视图同形 + courseId);
 * - POST 手动创建一门课程规则。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listTimetableOccurrences } from "@/feature/calendar/application/usecases/timetable-queries";
import { createTimetableCourse } from "@/feature/calendar/application/usecases/timetable-service";
import {
  timetableCourseInputSchema,
  timetableCoursesQuerySchema,
} from "@/feature/calendar/validation";

export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    timetableCoursesQuerySchema,
    (userId, q) => listTimetableOccurrences(userId, q.week),
  );
  return respondWith(result);
}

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
    timetableCourseInputSchema,
    (userId, input) => createTimetableCourse(userId, input),
  );
  return respondWith(result);
}
