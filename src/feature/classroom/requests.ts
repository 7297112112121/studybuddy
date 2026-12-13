/**
 * 课堂代码域统一接口端点词汇:列表/新建/按份读写/指针的 URL、方法与
 * 请求体组装单一来源,供域 store 读/写编排调用;本文件不触碰状态,不依赖
 * stores;响应契约复验与错误归一由统一接口客户端契约切面承担。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiClassroomCode } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import { CLASSROOM_CODE_NAME_DUPLICATE } from "@/feature/classroom/error";
import {
  classroomCodeListViewSchema,
  classroomCodeViewSchema,
  classroomRunViewSchema,
  type ClassroomCodeListView,
  type ClassroomCodeView,
  type ClassroomRunInput,
  type ClassroomRunView,
  type CreateClassroomCodeInput,
  type LastOpenedCodeInput,
  type SaveClassroomCodeInput,
} from "@/feature/classroom/validation";

/** 列表端点:名下全部课堂代码(创建序)与上次打开指针。 */
export function fetchClassroomCodes(): Promise<
  ApiResult<ClassroomCodeListView, ApiErrorCode>
> {
  return requestContractResult<ClassroomCodeListView>(
    API_ROUTES.classroomCodes,
    undefined,
    classroomCodeListViewSchema,
  );
}

/** 新建端点错误词汇:基础码 + 名称唯一冲突域码。 */
export type CreateClassroomCodeError =
  ApiErrorCode | typeof CLASSROOM_CODE_NAME_DUPLICATE;

/** 新建端点:载荷为新建份视图;名称唯一冲突归一唯一冲突域码。 */
export function createClassroomCode(
  input: CreateClassroomCodeInput,
): Promise<ApiResult<ClassroomCodeView, CreateClassroomCodeError>> {
  return requestContractResult<ClassroomCodeView>(
    API_ROUTES.classroomCodes,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    classroomCodeViewSchema,
  );
}

/** 按份读端点:载荷为按份视图。 */
export function fetchClassroomCode(
  codeId: string,
): Promise<ApiResult<ClassroomCodeView, ApiErrorCode>> {
  return requestContractResult<ClassroomCodeView>(
    apiClassroomCode(codeId),
    undefined,
    classroomCodeViewSchema,
  );
}

/** 按份写端点:内容+语言整体覆盖保存,成功无载荷。 */
export function putClassroomCode(
  codeId: string,
  input: SaveClassroomCodeInput,
): Promise<ApiResult> {
  return requestContractResult(apiClassroomCode(codeId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

/** 指针写端点:整体覆盖写入(可空指针),成功无载荷。 */
export function putLastOpenedCode(
  input: LastOpenedCodeInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.classroomCodeLastOpened, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

/** 运行端点:载荷为运行结果视图(终态一次写入);技术失败由契约切面归一兜底码。 */
export function runClassroomCode(
  input: ClassroomRunInput,
): Promise<ApiResult<ClassroomRunView, ApiErrorCode>> {
  return requestContractResult<ClassroomRunView>(
    API_ROUTES.classroomRun,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    classroomRunViewSchema,
  );
}
