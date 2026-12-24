/** 内容域 barrel:唯一公共契约出口(对齐 apps/web 域 barrel 约定)。 */
export {
  listEntries,
  getEntry,
} from "./application/usecases/queries";
export {
  createEntry,
  saveEntry,
  deleteEntry,
  exportAll,
} from "./application/usecases/service";
export {
  entryListInputSchema,
  entryCreateInputSchema,
  entrySaveInputSchema,
  ENTRY_DIRS,
  ENTRY_NAME_MAX,
  type EntryDir,
  type EntryView,
  type EntryDetail,
  type EntryFileView,
  type ExportResult,
} from "./validation";
export { ContentListPageClient } from "./presentation/components/ContentListPageClient";
export { EntryEditorClient } from "./presentation/components/EntryEditorClient";
