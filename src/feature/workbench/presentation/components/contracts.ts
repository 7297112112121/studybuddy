/**
 * 工作台域前端组件签名契约(仅类型定义;组件壳归 product_design 步骤 7 直画)。
 * 组件名与 Props 事件回调单一来源,组合层 hook 与展示件共用。
 */
import type { ReactNode } from "react";

import type { RecommendedPracticeView } from "@/feature/bank/validation";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import type {
  ClassroomCodeView,
  ClassroomLanguage,
} from "@/feature/classroom/validation";
import type { WorkbenchCardType } from "@/feature/workbench/validation";

/** 单卡数据读取状态(每卡独立,互不阻断)。 */
export type WorkbenchCardStatus = "loading" | "ready" | "error";

/** 卡片壳:标题 + 上移/下移/移除操作 + 内容区(纯展示)。 */
export type WorkbenchCardProps = {
  cardType: WorkbenchCardType;
  title: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  children: ReactNode;
};

/** 今日安排卡片内容:当天带时间的日程条目,只读。 */
export type TodayScheduleCardProps = {
  status: WorkbenchCardStatus;
  today: string;
  entries: CalendarEntryView[];
  onRetry: () => void;
};

/** 最近课堂卡片内容:上次打开代码的名称与语言,只读。 */
export type RecentClassroomCardProps = {
  status: WorkbenchCardStatus;
  codeName: string | null;
  language: ClassroomLanguage | null;
  onRetry: () => void;
};

/** 课堂代码卡片内容:上次打开课堂代码的只读视图与去课堂运行入口。 */
export type ClassroomCodeCardProps = {
  status: WorkbenchCardStatus;
  code: ClassroomCodeView | null;
  onRetry: () => void;
};

/** 推荐练习卡片内容:推荐科目与章节 + 开始练习入口。 */
export type RecommendedPracticeCardProps = {
  status: WorkbenchCardStatus;
  recommendation: RecommendedPracticeView | null;
  onRetry: () => void;
};

/** 添加卡片弹窗:列出尚未添加的卡片并可追加。 */
export type AddCardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addableCards: {
    type: WorkbenchCardType;
    title: string;
    description: string;
  }[];
  onAdd: (type: WorkbenchCardType) => void;
};
