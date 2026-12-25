/** 编号域 barrel:唯一公共契约出口(对齐 content 域 barrel 约定)。 */
export {
  listNumberingTypes,
  listIssuedNumbers,
} from "./application/usecases/queries";
export {
  createNumberingType,
  issueNumber,
  issueNumberByKey,
  deleteNumberingType,
  updateNumberingBaseline,
} from "./application/usecases/service";
export {
  numberingTypeCreateInputSchema,
  numberingBaselineUpdateInputSchema,
  numberingIssueByKeyInputSchema,
  TYPE_KEY_RE,
  BUILTIN_TYPE_KEYS,
  BASELINE_MIN,
  type NumberingTypeView,
  type IssuedNumberView,
  type IssueNumberResult,
} from "./validation";
export { NumberingPageClient } from "./presentation/components/NumberingPageClient";
