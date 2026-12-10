import type { Habit, HabitLog, Rec } from "@/core/db/types";
import { addDays, addJMonths, diffDays, endOfJMonth, startOfJMonth, startOfWeek, today, weekdayIndex, eachDay } from "@/core/lib/jalali";

/** قوانین XP و سطح (قابل تنظیم در همین‌جا) */
export const XP_RULES = {
  base: 10,
  priority: { low: 1, medium: 1.25, high: 1.5 } as Record<string, number>,
  fullDayBonus: 20,
  levelBase: 50, // سطح n از XP برابر levelBase*(n-1)^2 آغاز می‌شود
};

export function levelInfo(xp: number) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / XP_RULES.levelBase)) + 1;
  const from = XP_RULES.levelBase * (level - 1) ** 2;
  const to = XP_RULES.levelBase * level ** 2;
  return { level, from, to, progress: ((xp - from) / (to - from)) * 100, toNext: to - xp };
}

export type LogIndex = Map<string, Map<string, Rec<HabitLog>>>;
export function indexLogs(logs: Rec<HabitLog>[]): LogIndex {
  const m: LogIndex = new Map();
  for (const l of logs) {
    let h = m.get(l.habitId);
    if (!h) m.set(l.habitId, (h = new Map()));
    h.set(l.date, l);
  }
  return m;
}
export const logId = (habitId: string, date: string) => `${habitId}_${date}`;

export function isDoneValue(h: Pick<Habit, "type" | "target">, value: number) {
  return h.type === "boolean" ? value > 0 : value >= (h.target || 1);
}
export function isFlex(h: Pick<Habit, "schedule">) {
  return h.schedule === "weekly_n" || h.schedule === "monthly_n";
}
function periodBounds(h: Pick<Habit, "schedule">, date: string) {
  return h.schedule === "weekly_n" ? { from: startOfWeek(date), to: addDays(startOfWeek(date), 6) } : { from: startOfJMonth(date), to: endOfJMonth(date) };
}
function doneInPeriod(h: Rec<Habit>, idx: LogIndex, from: string, to: string, before?: string) {
  const m = idx.get(h.id);
  if (!m) return 0;
  let n = 0;
  for (const [d, l] of m) if (l.kind === "log" && l.done && d >= from && d <= to && (!before || d < before)) n++;
  return n;
}

export function isScheduled(h: Rec<Habit>, date: string, idx?: LogIndex): boolean {
  if (!h.active || date < h.startDate || (h.endDate && date > h.endDate)) return false;
  switch (h.schedule) {
    case "daily":
    case "custom":
      return true;
    case "weekdays":
      return (h.days ?? []).includes(weekdayIndex(date));
    default: {
      const n = h.timesPer || 1;
      const l = idx?.get(h.id)?.get(date);
      if (l?.kind === "log" && l.done) return true;
      const b = periodBounds(h, date);
      return doneInPeriod(h, idx ?? new Map(), b.from, b.to, date) < n;
    }
  }
}

export type DayStatus = "done" | "missed" | "rest" | "na" | "pending";
export function dayStatus(h: Rec<Habit>, date: string, idx: LogIndex, now = today()): DayStatus {
  const l = idx.get(h.id)?.get(date);
  if (l?.kind === "freeze") return "rest";
  if (l?.kind === "log" && l.done) return "done";
  if (!isScheduled(h, date, idx)) return "na";
  return date >= now ? "pending" : "missed";
}

export function dayCompletion(habits: Rec<Habit>[], date: string, idx: LogIndex, now = today()) {
  let scheduled = 0, done = 0;
  for (const h of habits) {
    const s = dayStatus(h, date, idx, now);
    if (s === "rest" || s === "na") continue;
    scheduled++;
    if (s === "done") done++;
  }
  return { scheduled, done, pct: scheduled ? (done / scheduled) * 100 : null };
}

export interface StreakInfo { current: number; best: number; unit: "روز" | "هفته" | "ماه"; success: number; failed: number }
export function streakInfo(h: Rec<Habit>, idx: LogIndex, now = today()): StreakInfo {
  let run = 0, best = 0, success = 0, failed = 0;
  if (isFlex(h)) {
    const n = h.timesPer || 1;
    const step = (d: string) => (h.schedule === "weekly_n" ? addDays(d, 7) : addJMonths(startOfJMonth(d), 1));
    let p = periodBounds(h, h.startDate).from;
    for (let g = 0; g < 1200 && p <= now; g++, p = step(p)) {
      const b = periodBounds(h, p);
      const c = doneInPeriod(h, idx, b.from, b.to);
      const isCur = now >= b.from && now <= b.to;
      if (c >= n) { run++; success++; best = Math.max(best, run); }
      else if (!isCur) { run = 0; failed++; }
    }
    return { current: run, best, unit: h.schedule === "weekly_n" ? "هفته" : "ماه", success, failed };
  }
  const start = h.startDate;
  if (start > now) return { current: 0, best: 0, unit: "روز", success: 0, failed: 0 };
  const n = diffDays(start, now);
  for (let i = 0; i <= n; i++) {
    const d = addDays(start, i);
    const s = dayStatus(h, d, idx, now);
    if (s === "done") { run++; success++; best = Math.max(best, run); }
    else if (s === "missed") { run = 0; failed++; }
  }
  return { current: run, best, unit: "روز", success, failed };
}

/** اولین تاریخی که استمرار روزانه به n رسیده است (برای دستاوردها) */
export function streakReachedDate(h: Rec<Habit>, idx: LogIndex, n: number, now = today()): string | null {
  if (isFlex(h) || h.startDate > now) return null;
  let run = 0;
  for (const d of eachDay(h.startDate, now)) {
    const s = dayStatus(h, d, idx, now);
    if (s === "done") { run++; if (run >= n) return d; }
    else if (s === "missed") run = 0;
  }
  return null;
}

export function freezesUsedInMonth(logs: Rec<HabitLog>[], habitId: string, date: string) {
  const f = startOfJMonth(date), t = endOfJMonth(date);
  return logs.filter((l) => l.habitId === habitId && l.kind === "freeze" && l.date >= f && l.date <= t).length;
}

export function totalXp(habits: Rec<Habit>[], logs: Rec<HabitLog>[], now = today()) {
  const byId = new Map(habits.map((h) => [h.id, h]));
  let xp = 0;
  const dates = new Set<string>();
  for (const l of logs) {
    const h = byId.get(l.habitId);
    if (!h || l.kind !== "log" || !l.done) continue;
    xp += XP_RULES.base * (XP_RULES.priority[h.priority] ?? 1);
    dates.add(l.date);
  }
  const idx = indexLogs(logs);
  for (const d of dates) {
    const c = dayCompletion(habits, d, idx, now);
    if (c.scheduled > 0 && c.done === c.scheduled) xp += XP_RULES.fullDayBonus;
  }
  return Math.round(xp);
}

export function valueProgress(h: Habit, value: number) {
  return h.type === "boolean" ? (value > 0 ? 100 : 0) : Math.min(100, (value / (h.target || 1)) * 100);
}
