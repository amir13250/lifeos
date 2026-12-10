import type { AppPrefs, Data } from "./db/types";
import { JMONTHS, formatJ, jParts, startOfJMonth, startOfWeek, today } from "./lib/jalali";
import { fa, fmtMoney, fmtNum, fmtPct } from "./lib/fa";
import { inRange, rangeDates, rangeDays, type DateRange } from "./lib/ranges";
import { avg, sum } from "./lib/utils";
import { budgetStatus, incomeExpense, netWorthAt, type Conv } from "@/modules/finance/logic";
import { goalProgress } from "@/modules/goals/logic";
import { dayCompletion, indexLogs, streakInfo, totalXp } from "@/modules/habits/logic";
import { computeLifeScore, lifeScoreSeries } from "./lifeScore";

export type ModuleKey = "finance" | "health" | "habits" | "goals" | "learning" | "tasks" | "calendar" | "life";
export type Unit = "count" | "money" | "percent" | "hours" | "glucose" | "kg" | "score";
export type Point = { label: string; value: number; date?: string };
export interface Row { label: string; value: string; sub?: string }
export interface MetricCtx { data: Data; range: DateRange; base: string; prefs: AppPrefs; conv: Conv; now: string }
export interface MetricDef {
  id: string;
  module: ModuleKey;
  title: string;
  unit: Unit;
  scalar?: (c: MetricCtx) => number | null;
  series?: (c: MetricCtx) => Point[];
  breakdown?: (c: MetricCtx) => Point[];
  rows?: (c: MetricCtx) => Row[];
}

export const MODULE_TITLES: Record<ModuleKey, string> = { finance: "مالی", health: "سلامت", habits: "عادت‌ها", goals: "اهداف", learning: "یادگیری", tasks: "وظایف", calendar: "تقویم", life: "امتیاز زندگی" };

export function formatMetric(v: number | null | undefined, unit: Unit, base: string): string {
  if (v == null || !isFinite(v)) return "—";
  switch (unit) {
    case "money": return fmtMoney(v, base);
    case "percent": return fmtPct(v);
    case "hours": return fmtNum(v, 1) + " ساعت";
    case "glucose": return fmtNum(v, 0) + " mg/dL";
    case "kg": return fmtNum(v, 1) + " کیلوگرم";
    case "score": return fmtNum(v, 0) + " از ۱۰۰";
    default: return fmtNum(v, v % 1 ? 1 : 0);
  }
}

/* ---------- ابزار سری‌ها ---------- */
type DV = { date: string; value: number };
export function bucketize(pts: DV[], range: DateRange, mode: "sum" | "avg" | "last"): Point[] {
  const n = rangeDays(range);
  const key = n <= 45 ? (d: string) => d : n <= 200 ? (d: string) => startOfWeek(d) : (d: string) => startOfJMonth(d);
  const multiYear = jParts(range.from).jy !== jParts(range.to).jy;
  const label = (k: string) => (n <= 200 ? formatJ(k, "dayMonth") : multiYear ? fa(`${JMONTHS[jParts(k).jm - 1]} ${jParts(k).jy % 100}`) : JMONTHS[jParts(k).jm - 1]);
  const groups = new Map<string, number[]>();
  for (const p of [...pts].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const k = key(p.date);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(p.value);
  }
  return Array.from(groups, ([k, vs]) => ({ date: k, label: label(k), value: mode === "sum" ? sum(vs) : mode === "avg" ? avg(vs)! : vs[vs.length - 1] }));
}
function sumSeries(range: DateRange, m: Map<string, number>): Point[] {
  return bucketize(rangeDates(range).map((d) => ({ date: d, value: m.get(d) ?? 0 })), range, "sum");
}
const countBy = <T,>(rows: T[], f: (r: T) => string | undefined): Map<string, number> => {
  const m = new Map<string, number>();
  for (const r of rows) { const d = f(r); if (d) m.set(d, (m.get(d) ?? 0) + 1); }
  return m;
};
const dayOf = (s?: string) => (s ? s.slice(0, 10) : undefined);

function catBreakdown(c: MetricCtx): Point[] {
  const m = new Map<string, number>();
  for (const t of c.data.transactions) {
    if (t.type !== "expense" || !inRange(t.date, c.range)) continue;
    const name = c.data.categories.find((x) => x.id === t.categoryId)?.name ?? "بدون دسته";
    m.set(name, (m.get(name) ?? 0) + c.conv(t.amount, t.currency, t.date));
  }
  return Array.from(m, ([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

export function glucoseIn(c: MetricCtx) {
  return c.data.glucose.filter((g) => inRange(g.date, c.range));
}
const latestBody = (c: MetricCtx, k: "weight") => c.data.body.filter((b) => b[k] != null).sort((a, b) => (a.date < b.date ? -1 : 1));

export const METRICS: MetricDef[] = [
  { id: "fin.income", module: "finance", title: "درآمد", unit: "money", scalar: (c) => incomeExpense(c.data.transactions, c.range, c.conv).income, series: (c) => sumSeries(c.range, incomeExpense(c.data.transactions, c.range, c.conv).inc) },
  { id: "fin.expense", module: "finance", title: "هزینه", unit: "money", scalar: (c) => incomeExpense(c.data.transactions, c.range, c.conv).expense, series: (c) => sumSeries(c.range, incomeExpense(c.data.transactions, c.range, c.conv).exp), breakdown: catBreakdown },
  { id: "fin.net", module: "finance", title: "جریان نقدینگی خالص", unit: "money", scalar: (c) => incomeExpense(c.data.transactions, c.range, c.conv).net, series: (c) => {
      const r = incomeExpense(c.data.transactions, c.range, c.conv);
      return bucketize(rangeDates(c.range).map((d) => ({ date: d, value: (r.inc.get(d) ?? 0) - (r.exp.get(d) ?? 0) })), c.range, "sum");
    } },
  { id: "fin.networth", module: "finance", title: "خالص دارایی", unit: "money", scalar: (c) => netWorthAt(c.data, c.conv).net, series: (c) => {
      const ds = rangeDates(c.range);
      const step = Math.max(1, Math.floor(ds.length / 12));
      const pick = ds.filter((_, i) => i % step === 0 || i === ds.length - 1);
      return pick.map((d) => ({ date: d, label: formatJ(d, "dayMonth"), value: netWorthAt(c.data, c.conv, d).net }));
    } },
  { id: "fin.expenseByCategory", module: "finance", title: "هزینه به تفکیک دسته", unit: "money", breakdown: catBreakdown, rows: (c) => catBreakdown(c).map((p) => ({ label: p.label, value: fmtMoney(p.value, c.base) })) },
  { id: "fin.budget", module: "finance", title: "بودجه مصرف‌شده", unit: "percent", scalar: (c) => {
      const bs = c.data.budgets.filter((b) => b.scope === "monthly" && !b.categoryId);
      if (!bs.length) return null;
      const st = bs.map((b) => budgetStatus(b, c.data.transactions, c.conv, c.now));
      const l = sum(st.map((s) => s.limit));
      return l ? (sum(st.map((s) => s.spent)) / l) * 100 : null;
    } },
  { id: "fin.savingsRate", module: "finance", title: "نرخ پس‌انداز", unit: "percent", scalar: (c) => { const r = incomeExpense(c.data.transactions, c.range, c.conv); return r.income > 0 ? (r.net / r.income) * 100 : null; } },

  { id: "health.glucoseAvg", module: "health", title: "میانگین قند خون", unit: "glucose", scalar: (c) => avg(glucoseIn(c).map((g) => g.value)), series: (c) => bucketize(Array.from(glucoseIn(c).reduce((m, g) => m.set(g.date, [...(m.get(g.date) ?? []), g.value]), new Map<string, number[]>()), ([date, v]) => ({ date, value: avg(v)! })), c.range, "avg") },
  { id: "health.glucoseCount", module: "health", title: "تعداد اندازه‌گیری قند", unit: "count", scalar: (c) => glucoseIn(c).length, series: (c) => sumSeries(c.range, countBy(glucoseIn(c), (g) => g.date)) },
  { id: "health.glucoseInRange", module: "health", title: "قند داخل محدودهٔ هدف", unit: "percent", scalar: (c) => { const g = glucoseIn(c); return g.length ? (g.filter((x) => x.value >= c.prefs.glucoseMin && x.value <= c.prefs.glucoseMax).length / g.length) * 100 : null; } },
  { id: "health.weight", module: "health", title: "وزن", unit: "kg", scalar: (c) => latestBody(c, "weight").slice(-1)[0]?.weight ?? null, series: (c) => bucketize(latestBody(c, "weight").filter((b) => inRange(b.date, c.range)).map((b) => ({ date: b.date, value: b.weight! })), c.range, "last") },
  { id: "health.hba1c", module: "health", title: "آخرین HbA1c", unit: "percent", scalar: (c) => [...c.data.hba1c].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-1)[0]?.value ?? null, series: (c) => bucketize(c.data.hba1c.filter((h) => inRange(h.date, c.range)).map((h) => ({ date: h.date, value: h.value })), c.range, "last") },

  { id: "habits.completion", module: "habits", title: "درصد تکمیل عادت‌ها", unit: "percent", scalar: (c) => {
      const idx = indexLogs(c.data.habitLogs);
      return avg(rangeDates(c.range).filter((d) => d <= c.now).map((d) => dayCompletion(c.data.habits, d, idx, c.now).pct).filter((x): x is number => x != null));
    }, series: (c) => {
      const idx = indexLogs(c.data.habitLogs);
      const pts: DV[] = [];
      for (const d of rangeDates(c.range)) { if (d > c.now) break; const p = dayCompletion(c.data.habits, d, idx, c.now).pct; if (p != null) pts.push({ date: d, value: p }); }
      return bucketize(pts, c.range, "avg");
    } },
  { id: "habits.done", module: "habits", title: "عادت‌های انجام‌شده", unit: "count", scalar: (c) => c.data.habitLogs.filter((l) => l.kind === "log" && l.done && inRange(l.date, c.range)).length, series: (c) => sumSeries(c.range, countBy(c.data.habitLogs.filter((l) => l.kind === "log" && l.done), (l) => l.date)) },
  { id: "habits.bestStreak", module: "habits", title: "بهترین استمرار (روز)", unit: "count", scalar: (c) => { const idx = indexLogs(c.data.habitLogs); const v = c.data.habits.filter((h) => h.schedule !== "weekly_n" && h.schedule !== "monthly_n").map((h) => streakInfo(h, idx, c.now).best); return v.length ? Math.max(...v) : null; } },
  { id: "habits.xp", module: "habits", title: "مجموع XP عادت‌ها", unit: "count", scalar: (c) => (c.data.habits.length ? totalXp(c.data.habits, c.data.habitLogs, c.now) : null) },

  { id: "goals.progress", module: "goals", title: "میانگین پیشرفت اهداف فعال", unit: "percent", scalar: (c) => avg(c.data.goals.filter((g) => g.status === "active").map((g) => goalProgress(g, c.data))) },
  { id: "goals.active", module: "goals", title: "اهداف فعال", unit: "count", scalar: (c) => c.data.goals.filter((g) => g.status === "active").length },
  { id: "goals.completed", module: "goals", title: "اهداف تکمیل‌شده", unit: "count", scalar: (c) => c.data.goals.filter((g) => g.status === "completed" && inRange(g.completedAt, c.range)).length },
  { id: "goals.list", module: "goals", title: "فهرست اهداف فعال", unit: "percent", rows: (c) => c.data.goals.filter((g) => g.status === "active").map((g) => ({ label: g.title, value: fmtPct(goalProgress(g, c.data)), sub: g.deadline ? `مهلت ${formatJ(g.deadline)}` : undefined })) },

  { id: "learn.hours", module: "learning", title: "ساعات مطالعه", unit: "hours", scalar: (c) => sum(c.data.studyLogs.filter((l) => inRange(l.date, c.range)).map((l) => l.minutes)) / 60, series: (c) => {
      const m = new Map<string, number>();
      for (const l of c.data.studyLogs) if (inRange(l.date, c.range)) m.set(l.date, (m.get(l.date) ?? 0) + l.minutes / 60);
      return sumSeries(c.range, m);
    }, breakdown: (c) => {
      const m = new Map<string, number>();
      for (const l of c.data.studyLogs) if (inRange(l.date, c.range)) { const n = c.data.skills.find((s) => s.id === l.skillId)?.title ?? "نامشخص"; m.set(n, (m.get(n) ?? 0) + l.minutes / 60); }
      return Array.from(m, ([label, value]) => ({ label, value }));
    } },
  { id: "learn.topics", module: "learning", title: "موضوعات تکمیل‌شده", unit: "count", scalar: (c) => c.data.topics.filter((t) => t.done && inRange(t.doneDate, c.range)).length },
  { id: "learn.notes", module: "learning", title: "یادداشت‌های جدید", unit: "count", scalar: (c) => c.data.notes.filter((n) => inRange(dayOf(n.createdAt), c.range)).length },

  { id: "tasks.completed", module: "tasks", title: "وظایف تکمیل‌شده", unit: "count", scalar: (c) => c.data.tasks.filter((t) => t.status === "done" && inRange(dayOf(t.completedAt), c.range)).length, series: (c) => sumSeries(c.range, countBy(c.data.tasks.filter((t) => t.status === "done"), (t) => dayOf(t.completedAt))) },
  { id: "tasks.completion", module: "tasks", title: "درصد تکمیل وظایف", unit: "percent", scalar: (c) => { const s = c.data.tasks.filter((t) => t.status !== "archived" && t.due && inRange(t.due, c.range)); return s.length ? (s.filter((t) => t.status === "done").length / s.length) * 100 : null; } },
  { id: "tasks.remaining", module: "tasks", title: "وظایف باقی‌مانده", unit: "count", scalar: (c) => c.data.tasks.filter((t) => t.status === "todo" || t.status === "doing").length },
  { id: "tasks.byStatus", module: "tasks", title: "وضعیت وظایف", unit: "count", breakdown: (c) => [["todo", "انجام نشده"], ["doing", "در حال انجام"], ["done", "انجام شده"]].map(([k, l]) => ({ label: l, value: c.data.tasks.filter((t) => t.status === k).length })) },
  { id: "cal.events", module: "calendar", title: "رویدادهای شخصی", unit: "count", scalar: (c) => c.data.events.filter((e) => inRange(e.date, c.range)).length, series: (c) => sumSeries(c.range, countBy(c.data.events, (e) => e.date)) },

  { id: "life.score", module: "life", title: "امتیاز زندگی", unit: "score", scalar: (c) => computeLifeScore(c, c.range).score, series: (c) => lifeScoreSeries({ data: c.data, prefs: c.prefs, conv: c.conv, now: c.range.to }, Math.min(14, rangeDays(c.range))).filter((p) => p.score != null).map((p) => ({ date: p.date, label: formatJ(p.date, "dayMonth"), value: p.score! })) },
];

export const METRIC_MAP = new Map(METRICS.map((m) => [m.id, m]));

export function metricPoints(m: MetricDef, c: MetricCtx): Point[] {
  return m.series?.(c) ?? [];
}
export function metricBreakdown(m: MetricDef, c: MetricCtx): Point[] {
  return m.breakdown?.(c) ?? m.series?.(c).map((p) => ({ label: p.label, value: p.value })) ?? [];
}
export function metricRows(m: MetricDef, c: MetricCtx): Row[] {
  if (m.rows) return m.rows(c);
  if (m.breakdown) return m.breakdown(c).map((p) => ({ label: p.label, value: formatMetric(p.value, m.unit, c.base) }));
  if (m.series) return m.series(c).map((p) => ({ label: p.label, value: formatMetric(p.value, m.unit, c.base) }));
  const v = m.scalar?.(c);
  return v == null ? [] : [{ label: m.title, value: formatMetric(v, m.unit, c.base) }];
}
export const todayStr = today;
