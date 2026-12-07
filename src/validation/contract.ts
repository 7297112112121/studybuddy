/**
 * 统一接口契约切面的无入参占位:写端点无请求体、读端点无查询参数时,
 * route 壳以本占位过契约内核,避免各壳复引 zod。
 */
import { z } from "zod";

export const NO_INPUT_SCHEMA = z.any();
