/**
 * 闹钟式定时规格 → 标准 5 段 cron 折算(域内纯计算,无 React/无状态):
 * 注册到框架 /schedule/ 域的唯一形态转换。once 以单分钟 cron 表达单次
 * 触发;周期按闹钟粒度展开(daily/weekly/monthly)。
 */
import type { DispatchScheduleSpec } from "@/feature/dispatch/validation";

/**
 * 注册时区常量:闹钟式时刻(onceAt/time)按北京时间语义注册到框架
 * /schedule/ 域(框架缺省 UTC,须显式携带 IANA 名称)。
 */
export const DISPATCH_TIMEZONE = "Asia/Shanghai";

/** 时刻 "HH:mm" → cron 的 "分 时" 两段。 */
function timeToCronParts(time: string): { minute: string; hour: string } {
  const [hour, minute] = time.split(":");
  return { minute: String(Number(minute)), hour: String(Number(hour)) };
}

/** 绝对时刻 → 注册时区(Asia/Shanghai)墙上时刻各段,与运行机时区无关。 */
function toCronPartsAtDispatchTimezone(at: Date): {
  minute: string;
  hour: string;
  day: string;
  month: string;
} {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: DISPATCH_TIMEZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value] as const),
  );
  return {
    minute: String(Number(parts.minute)),
    hour: String(Number(parts.hour === "24" ? "0" : parts.hour)),
    day: String(Number(parts.day)),
    month: String(Number(parts.month)),
  };
}

/** 闹钟式规格 → cron 表达式;非法组合返回 null(校验层已拦,防御臂)。 */
export function scheduleSpecToCron(spec: DispatchScheduleSpec): string | null {
  if (spec.mode === "once") {
    if (spec.onceAt === undefined) return null;
    const at = new Date(spec.onceAt);
    if (Number.isNaN(at.getTime())) return null;
    const { minute, hour, day, month } = toCronPartsAtDispatchTimezone(at);
    return `${minute} ${hour} ${day} ${month} *`;
  }
  if (spec.time === undefined || !isTimeValid(spec.time)) return null;
  const { minute, hour } = timeToCronParts(spec.time);
  if (spec.mode === "daily") {
    return `${minute} ${hour} * * *`;
  }
  if (spec.mode === "weekly") {
    if (spec.weekday === undefined) return null;
    return `${minute} ${hour} * * ${spec.weekday}`;
  }
  if (spec.mode === "monthly") {
    if (spec.dayOfMonth === undefined) return null;
    return `${minute} ${hour} ${spec.dayOfMonth} * *`;
  }
  return null;
}

/** 时刻格式防御臂(与 validation 层正则同形)。 */
function isTimeValid(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}
