/**
 * 管家触达已读端点(AXY-30):点开管家会话即标记(POST,无载荷)。
 */
import {
  respondWith,
  withSessionApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { markButlerOutreachRead } from "@/feature/butler-outreach/application/usecases/service";

/** 写端点:标记已读(lastReadAt=now)。 */
export async function POST(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    (userId) => markButlerOutreachRead(userId),
  );
  return respondWith(result);
}
