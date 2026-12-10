import type { AppPrefs, Data } from "./db/types";
import { addDays, today } from "./lib/jalali";
import { inRange, rangeDays, rangeDates, type DateRange } from "./lib/ranges";
import { avg, clamp, sum } from "./lib/utils";
import { budgetStatus, incomeExpense, type Conv } from "@/modules/finance/logic";
import { expectedProgress, goalProgress } from "@/modules/goals/logic";
import { dayCompletion, indexLogs } from "@/modules/habits/logic";

/**
 * Life Score — امتیاز کلی ۰ تا ۱۰۰
 *
 * فرمول: میانگین وزنی امتیاز ماژول‌هایی که در بازه «داده کافی» دارند.
 *   score = Σ(w_i × s_i) / Σ(w_i)   فقط برای ماژول‌های دارای داده
 * ماژولِ بدون داده کنار گذاشته می‌شود (نه صفر). اگر هیچ ماژولی داده کافی نداشته باشد → «داده کافی نیست».
 *
 * وزن‌ها: وظایف ۲۰٪، عادت‌ها ۲۰٪، سلامت ۱۵٪، مالی ۱۵٪، اهداف ۱۵٪، یادگیری ۱۵٪
 * امتیاز هر ماژول:
 *  - وظایف: درصد وظایفِ سررسید/تکمیل‌شده در بازه که انجام شده‌اند (حداقل n وظیفه)
 *  - عادت‌ها: میانگین درصد تکمیل روزهایی که عادت برنامه‌ریزی‌شده دارند (حداقل n روز + حداقل یک ثبت)
 *  - سلامت: درصد اندازه‌گیری‌های قند خون داخل محدودهٔ هدف (حداقل n اندازه‌گیری)
 *  - مالی: نرخ پس‌انداز (≥۲۰٪ = ۱۰۰، ۰٪ = ۵۰، −۵۰٪ = ۰) و در بازه‌های ماهانه، رعایت بودجه
 *  - اهداف: نسبت پیشرفت واقعی به پیشرفت زمانی موردانتظار هر هدف فعال
 *  - یادگیری: ساعات مطالعه نسبت به هدف روزانه (حداقل یک ثبت)
 * n (حداقل نمونه) = ۱ برای یک روز، ۲ برای ≤۷ روز، ۳ برای بازه‌های بلندتر.
 */
export type LifeModuleId = "tasks" | "habits" | "health" | "finance" | "goals" | "learning";
export const LIFE_WEIGHTS: Record<LifeModuleId, number> = { tasks: 0.2, habits: 0.2, health: 0.15, finance: 0.15, goals: 0.15, learning: 0.15 };
export const LIFE_TITLES: Record<LifeModuleId, string> = { tasks: "وظایف", habits: "عادت‌ها", health: "سلامت", finance: "مالی", goals: "اهداف", learning: "یادگیری" };

export interface ModuleScore { id: LifeModuleId; title: string; weight: number; score: number | null; reason?: string; share: number }
export interface LifeScoreResult { score: number | null; contributing: number; total: number; modules: ModuleScore[]; strengths: string[]; attention: string[]; status: "ok" | "insufficient" }

export function scoreFromSavingsRate(sr: number): number {
  if (sr >= 0.2) return 100;
  if (sr >= 0) return 50 + (sr / 0.2) * 50;
  return clamp(50 + sr * 100, 0, 100);
}
export function scoreFromBudgetUsage(usage: number): number {
  if (usage <= 0.8) return 100;
  if (usage <= 1) return 100 - ((usage - 0.8) / 0.2) * 30;
  return clamp(70 - (usage - 1) * 140, 0, 100);
}

export interface ScoreCtx { data: Data; prefs: AppPrefs; conv: Conv; now?: string }

export function computeLifeScore(c: ScoreCtx, range: DateRange): LifeScoreResult {
  const { data, prefs, conv } = c;
  const now = c.now ?? today();
  const n = rangeDays(range);
  const minN = n <= 1 ? 1 : n <= 7 ? 2 : 3;
  const raw: Record<LifeModuleId, { score: number | null; reason?: string }> = {} as never;

  // وظایف
  {
    const set = data.tasks.filter((t) => t.status !== "archived" && (t.due ? inRange(t.due, range) : t.status === "done" && inRange(t.completedAt, range)));
    if (set.length < minN) raw.tasks = { score: null, reason: `حداقل ${minN} وظیفه در بازه لازم است` };
    else raw.tasks = { score: (set.filter((t) => t.status === "done").length / set.length) * 100 };
  }
  // عادت‌ها
  {
    const idx = indexLogs(data.habitLogs);
    const pcts: number[] = [];
    for (const d of rangeDates(range)) {
      if (d > now) break;
      const r = dayCompletion(data.habits, d, idx, now);
      if (r.pct != null) pcts.push(r.pct);
    }
    const hasLog = data.habitLogs.some((l) => inRange(l.date, range));
    raw.habits = pcts.length >= minN && hasLog ? { score: avg(pcts)! } : { score: null, reason: "عادت برنامه‌ریزی‌شده یا ثبتی در بازه نیست" };
  }
  // سلامت
  {
    const g = data.glucose.filter((x) => inRange(x.date, range));
    raw.health = g.length >= minN ? { score: (g.filter((x) => x.value >= prefs.glucoseMin && x.value <= prefs.glucoseMax).length / g.length) * 100 } : { score: null, reason: `حداقل ${minN} اندازه‌گیری قند خون لازم است` };
  }
  // مالی
  {
    const ie = incomeExpense(data.transactions, range, conv);
    const parts: number[] = [];
    if (ie.income > 0) parts.push(scoreFromSavingsRate((ie.income - ie.expense) / ie.income));
    if (n >= 28) {
      const bs = data.budgets.filter((b) => b.scope === "monthly" && !b.categoryId);
      if (bs.length) {
        const st = bs.map((b) => budgetStatus(b, data.transactions, conv, range.to));
        const limit = sum(st.map((s) => s.limit));
        if (limit > 0 && ie.expense > 0) parts.push(scoreFromBudgetUsage(sum(st.map((s) => s.spent)) / limit));
      }
    }
    raw.finance = parts.length ? { score: avg(parts)! } : { score: null, reason: "درآمد یا بودجه‌ای برای محاسبه ثبت نشده" };
  }
  // اهداف
  {
    const rows = data.goals.filter((g) => g.status === "active" || (g.status === "completed" && inRange(g.completedAt, range)));
    const sc = rows.map((g) => {
      if (g.status === "completed") return 100;
      const p = goalProgress(g, data);
      const e = expectedProgress(g, range.to);
      return e != null && e > 2 ? clamp((p / e) * 100, 0, 100) : p;
    });
    raw.goals = sc.length ? { score: avg(sc)! } : { score: null, reason: "هدف فعالی وجود ندارد" };
  }
  // یادگیری
  {
    const logs = data.studyLogs.filter((l) => inRange(l.date, range));
    const target = Math.max(1, prefs.dailyStudyTargetMin) * n;
    raw.learning = logs.length ? { score: clamp((sum(logs.map((l) => l.minutes)) / target) * 100, 0, 100) } : { score: null, reason: "مطالعه‌ای در بازه ثبت نشده" };
  }

  const ids = Object.keys(LIFE_WEIGHTS) as LifeModuleId[];
  const active = ids.filter((i) => raw[i].score != null);
  const wsum = sum(active.map((i) => LIFE_WEIGHTS[i]));
  const modules: ModuleScore[] = ids.map((id) => ({ id, title: LIFE_TITLES[id], weight: LIFE_WEIGHTS[id], score: raw[id].score, reason: raw[id].reason, share: raw[id].score != null && wsum ? (LIFE_WEIGHTS[id] / wsum) * 100 : 0 }));
  if (!active.length) return { score: null, contributing: 0, total: ids.length, modules, strengths: [], attention: [], status: "insufficient" };
  const score = sum(active.map((i) => LIFE_WEIGHTS[i] * raw[i].score!)) / wsum;
  return {
    score: Math.round(score),
    contributing: active.length,
    total: ids.length,
    modules,
    strengths: modules.filter((m) => m.score != null && m.score >= 75).map((m) => m.title),
    attention: modules.filter((m) => m.score != null && m.score < 50).map((m) => m.title),
    status: "ok",
  };
}

/** سری زمانی امتیاز: هر نقطه = امتیاز ۷ روز منتهی به آن روز */
export function lifeScoreSeries(c: ScoreCtx, days = 14): { date: string; score: number | null }[] {
  const now = c.now ?? today();
  const out: { date: string; score: number | null }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(now, -i);
    out.push({ date: d, score: computeLifeScore({ ...c, now: d }, { from: addDays(d, -6), to: d }).score });
  }
  return out;
}
