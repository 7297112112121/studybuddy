/**
 * 日历条目集合端点:读(GET)与写(POST)共用同一契约切面,
 * 会话守卫、入参复验与错误翻译均在切面内完成。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import {
  listMonthEntries,
  listUnplannedEntries,
  listWeekEntries,
} from "@/feature/calendar/application/usecases/queries";
import { createEntry } from "@/feature/calendar/application/usecases/service";
import {
  calendarEntriesQuerySchema,
  calendarEntryCreateInputSchema,
} from "@/feature/calendar/validation";

/** 条目集合读端点:?week=周一锚点读一周区间,?view=month&month=YYYY-MM 读月度
 *  区间,?scope=unplanned 读本人无计划日程集合(收纳候选)。 */
export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    calendarEntriesQuerySchema,
    async (userId, q) => {
      if ("week" in q) {
        return listWeekEntries(userId, q.week);
      }
      if ("scope" in q) {
        return listUnplannedEntries(userId);
      }
      return listMonthEntries(userId, q.month.year, q.month.month);
    },
  );
  return respondWith(result);
}

/** 条目写端点:新增一条日历条目,成功读回新建条目视图(AI 创建工具消费
 *  entryId;页面通道不消费载荷);计划内新建经可选 planId/orderValue 直接
 *  落归属与定序(归属变更运行期唯一经收纳/移出端点)。 */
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
    calendarEntryCreateInputSchema,
    (userId, input) => createEntry(userId, input),
  );
  return respondWith(result);
}
