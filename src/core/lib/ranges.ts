import { addDays, addJMonths, diffDays, eachDay, endOfJMonth, endOfJYear, startOfJMonth, startOfJYear, startOfWeek, today, addJYears } from "./jalali";

export type RangeKey =
  | "today" | "yesterday" | "last7" | "thisWeek" | "lastWeek" | "last30" | "thisMonth" | "lastMonth"
  | "last3m" | "last6m" | "thisYear" | "lastYear" | "custom";

export const RANGE_LABELS: Record<RangeKey, string> = {
  today: "امروز",
  yesterday: "دیروز",
  last7: "۷ روز گذشته",
  thisWeek: "این هفته",
  lastWeek: "هفته گذشته",
  last30: "۳۰ روز گذشته",
  thisMonth: "این ماه",
  lastMonth: "ماه گذشته",
  last3m: "۳ ماه گذشته",
  last6m: "۶ ماه گذشته",
  thisYear: "امسال",
  lastYear: "سال گذشته",
  custom: "بازه دلخواه",
};
export const RANGE_KEYS = Object.keys(RANGE_LABELS) as RangeKey[];

export interface DateRange {
  from: string;
  to: string;
}

const min = (a: string, b: string) => (a < b ? a : b);

export function resolveRange(key: RangeKey, custom?: { from?: string; to?: string }, now: string = today()): DateRange {
  switch (key) {
    case "today": return { from: now, to: now };
    case "yesterday": { const y = addDays(now, -1); return { from: y, to: y }; }
    case "last7": return { from: addDays(now, -6), to: now };
    case "thisWeek": return { from: startOfWeek(now), to: now };
    case "lastWeek": { const s = addDays(startOfWeek(now), -7); return { from: s, to: addDays(s, 6) }; }
    case "last30": return { from: addDays(now, -29), to: now };
    case "thisMonth": return { from: startOfJMonth(now), to: now };
    case "lastMonth": { const p = addJMonths(now, -1); return { from: startOfJMonth(p), to: endOfJMonth(p) }; }
    case "last3m": return { from: addDays(addJMonths(now, -3), 1), to: now };
    case "last6m": return { from: addDays(addJMonths(now, -6), 1), to: now };
    case "thisYear": return { from: startOfJYear(now), to: now };
    case "lastYear": { const p = addJYears(now, -1); return { from: startOfJYear(p), to: endOfJYear(p) }; }
    case "custom": {
      const f = custom?.from || addDays(now, -29);
      const t = custom?.to || now;
      return f <= t ? { from: f, to: t } : { from: t, to: f };
    }
  }
}

export const rangeDays = (r: DateRange) => diffDays(r.from, r.to) + 1;
export const inRange = (d: string | undefined | null, r: DateRange) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
export const rangeDates = (r: DateRange) => eachDay(r.from, r.to);

/** بازهٔ مقایسه: ماه جاری ↔ ماه قبل (به تعداد روز برابر)، هفته جاری ↔ هفته قبل، در غیر این صورت بازهٔ هم‌طول قبلی */
export function previousRange(key: RangeKey, r: DateRange): DateRange {
  const n = rangeDays(r);
  if (key === "thisMonth") {
    const p = addJMonths(r.from, -1);
    const f = startOfJMonth(p);
    return { from: f, to: min(addDays(f, n - 1), endOfJMonth(p)) };
  }
  if (key === "lastMonth") {
    const p = addJMonths(r.from, -1);
    return { from: startOfJMonth(p), to: endOfJMonth(p) };
  }
  const to = addDays(r.from, -1);
  return { from: addDays(to, -(n - 1)), to };
}
