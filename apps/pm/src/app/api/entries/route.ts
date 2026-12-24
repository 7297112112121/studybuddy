/** 内容集合端点:读(GET 列表,deleted 排除)与写(POST 新建)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { createEntry } from "@/feature/content/application/usecases/service";
import { listEntries } from "@/feature/content/application/usecases/queries";
import {
  entryCreateInputSchema,
  entryListInputSchema,
} from "@/feature/content/validation";

/** 内容列表读端点:active 内容项视图集合,可按目录过滤。 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const dirParam = url.searchParams.get("dir") ?? undefined;
  const parsed = entryListInputSchema.safeParse({ dir: dirParam });
  const input = parsed.success ? parsed.data : {};
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listEntries(userId, input),
  );
  return respondWith(result);
}

/** 内容新建写端点:BR-05 目录范围校验后创建,成功读回详情。 */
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
    entryCreateInputSchema,
    (userId, input) => createEntry(userId, input),
  );
  return respondWith(result);
}
