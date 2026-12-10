"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useData, usePrefs } from "@/core/db/hooks";
import { glucoseIn, METRIC_MAP } from "@/core/metrics";
import { fmtMoney, fmtNum, fa } from "@/core/lib/fa";
import { addDays, formatJ, today } from "@/core/lib/jalali";
import { inRange } from "@/core/lib/ranges";
import { SeriesChart } from "@/core/ui/charts";
import { Empty, Progress, Ring } from "@/core/ui/kit";
import { accountBalances, budgetStatus, debtStats } from "@/modules/finance/logic";
import { levelInfo, totalXp } from "@/modules/habits/logic";
import { goalProgress } from "@/modules/goals/logic";
import { useMetricCtx } from "./MetricWidget";
import { AchievementsWidget, DailyOverview, HabitsToday, LifeScoreWidget, PerformanceComparison, TodayTasks, UpcomingWidget } from "./widgets";
import type { BuiltinDef } from "./DashboardGrid";
import type { DateRange } from "@/core/lib/ranges";

function IncomeVsExpense({ range }: { range: DateRange }) {
  const ctx = useMetricCtx(range);
  const inc = METRIC_MAP.get("fin.income")!.series!(ctx);
  const exp = METRIC_MAP.get("fin.expense")!.series!(ctx);
  const data = inc.map((p, i) => ({ label: p.label, income: p.value, expense: exp[i]?.value ?? 0 }));
  return <SeriesChart data={data} kind="bar" series={[{ key: "income", name: "درآمد", color: "#14b57e" }, { key: "expense", name: "هزینه", color: "#ef4468" }]} fmt={(n) => fmtMoney(n, ctx.base)} />;
}
function AccountBalances() {
  const data = useData();
  const [prefs] = usePrefs();
  const bal = useMemo(() => accountBalances(data.accounts, data.transactions), [data.accounts, data.transactions]);
  if (!data.accounts.length) return <Empty title="حسابی ثبت نشده" action={<Link href="/finance/accounts" className="text-sm text-brand">ساخت حساب</Link>} />;
  void prefs;
  return <ul className="divide-y divide-line">{data.accounts.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="truncate">{a.name}</span><b className="whitespace-nowrap">{fmtMoney(bal.get(a.id) ?? 0, a.currency)}</b></li>)}</ul>;
}
function BudgetUse() {
  const ctx = useMetricCtx({ from: today(), to: today() });
  const bs = ctx.data.budgets;
  if (!bs.length) return <Empty title="بودجه‌ای تعریف نشده" action={<Link href="/finance/budgets" className="text-sm text-brand">تعریف بودجه</Link>} />;
  return (
    <div className="flex flex-col gap-3">
      {bs.slice(0, 6).map((b) => {
        const s = budgetStatus(b, ctx.data.transactions, ctx.conv);
        const name = ctx.data.categories.find((c) => c.id === b.categoryId)?.name ?? "کل هزینه‌ها";
        return <div key={b.id}><div className="mb-1 flex justify-between text-sm"><span>{name} ({b.scope === "monthly" ? "ماهانه" : "هفتگی"})</span><span className="text-muted">{fa(Math.round(s.pct))}٪</span></div><Progress value={s.pct} color={s.pct > 100 ? "var(--bad)" : s.pct > 80 ? "var(--warn)" : "var(--good)"} /></div>;
      })}
    </div>
  );
}
function DueSoon() {
  const data = useData();
  const t = today();
  const rows = data.debts.map((d) => ({ d, s: debtStats(d, data.debtPayments) })).filter((x) => x.s.nextDue && x.s.nextDue <= addDays(t, 45)).sort((a, b) => (a.s.nextDue! < b.s.nextDue! ? -1 : 1));
  if (!rows.length) return <Empty title="قسط نزدیکی وجود ندارد" />;
  return <ul className="divide-y divide-line">{rows.map(({ d, s }) => <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="truncate">{d.title}</span><span className={`whitespace-nowrap ${s.overdue ? "text-bad" : "text-muted"}`}>{formatJ(s.nextDue)} • {fmtMoney(d.installmentAmount ?? s.remaining, d.currency)}</span></li>)}</ul>;
}
function GlucoseTrend({ range }: { range: DateRange }) {
  const ctx = useMetricCtx(range);
  const rows = glucoseIn(ctx).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1)).map((g) => ({ label: `${formatJ(g.date, "dayMonth")} ${fa(g.time)}`, value: g.value }));
  return <SeriesChart data={rows} series={[{ key: "value", name: "قند خون", color: "#ef4468" }]} kind="line" refArea={{ y1: ctx.prefs.glucoseMin, y2: ctx.prefs.glucoseMax }} fmt={(n) => `${fmtNum(n)} mg/dL`} />;
}
function LevelCard() {
  const data = useData();
  const xp = totalXp(data.habits, data.habitLogs);
  const l = levelInfo(xp);
  return (
    <div className="flex items-center gap-4">
      <Ring value={l.progress} size={96} color="#f5a524"><div className="text-center"><div className="text-xs text-muted">سطح</div><div className="text-2xl font-black">{fa(l.level)}</div></div></Ring>
      <div className="text-sm"><div className="font-bold">{fa(xp)} XP</div><div className="text-muted">{fa(l.toNext)} امتیاز تا سطح {fa(l.level + 1)}</div></div>
    </div>
  );
}
function GoalDeadlines() {
  const data = useData();
  const rows = data.goals.filter((g) => g.status === "active" && g.deadline).sort((a, b) => (a.deadline! < b.deadline! ? -1 : 1)).slice(0, 6);
  if (!rows.length) return <Empty title="هدفی با مهلت ثبت نشده" />;
  return <ul className="flex flex-col gap-3">{rows.map((g) => <li key={g.id}><div className="mb-1 flex justify-between text-sm"><span className="truncate">{g.title}</span><span className={`text-xs ${g.deadline! < today() ? "text-bad" : "text-muted"}`}>{formatJ(g.deadline)}</span></div><Progress value={goalProgress(g, data)} color="#e056c1" /></li>)}</ul>;
}
function StudyBySkill({ range }: { range: DateRange }) {
  const data = useData();
  const rows = data.skills.map((s) => ({ s, m: data.studyLogs.filter((l) => l.skillId === s.id && inRange(l.date, range)).reduce((a, l) => a + l.minutes, 0) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m);
  const max = Math.max(1, ...rows.map((r) => r.m));
  if (!rows.length) return <Empty title="مطالعه‌ای در این بازه ثبت نشده" />;
  return <ul className="flex flex-col gap-3">{rows.map(({ s, m }) => <li key={s.id}><div className="mb-1 flex justify-between text-sm"><span>{s.title}</span><span className="text-muted">{fmtNum(m / 60, 1)} ساعت</span></div><Progress value={(m / max) * 100} color="#0ea5a4" /></li>)}</ul>;
}

export const SCOPE_BUILTINS: Record<string, BuiltinDef[]> = {
  main: [
    { id: "daily", title: "خلاصه عملکرد امروز", size: "full", render: () => <DailyOverview />, noRange: true },
    { id: "life", title: "امتیاز زندگی", size: "lg", render: () => <LifeScoreWidget />, noRange: true },
    { id: "habitsToday", title: "عادت‌های امروز", size: "md", render: () => <HabitsToday />, noRange: true },
    { id: "todayTasks", title: "وظایف امروز", size: "md", render: () => <TodayTasks />, noRange: true },
    { id: "upcoming", title: "پیش‌رو در تقویم", size: "md", render: () => <UpcomingWidget />, noRange: true },
    { id: "perf", title: "مقایسه عملکرد", size: "full", render: () => <PerformanceComparison />, noRange: true },
    { id: "k1", title: "وظایف تکمیل‌شده", size: "sm", metric: { id: "tasks.completed", view: "kpi" } },
    { id: "k2", title: "ساعات مطالعه", size: "sm", metric: { id: "learn.hours", view: "kpi" } },
    { id: "k3", title: "تکمیل عادت‌ها", size: "sm", metric: { id: "habits.completion", view: "kpi" } },
    { id: "k4", title: "خالص دارایی", size: "sm", metric: { id: "fin.networth", view: "kpi" } },
    { id: "achv", title: "دستاوردها", size: "full", render: () => <AchievementsWidget />, noRange: true },
    { id: "c1", title: "درآمد و هزینه", size: "md", render: ({ range }) => <IncomeVsExpense range={range} />, hidden: true },
    { id: "c2", title: "قند خون", size: "md", render: ({ range }) => <GlucoseTrend range={range} />, hidden: true },
  ],
  finance: [
    { id: "k1", title: "خالص دارایی", size: "sm", metric: { id: "fin.networth", view: "kpi" } },
    { id: "k2", title: "درآمد", size: "sm", metric: { id: "fin.income", view: "kpi" } },
    { id: "k3", title: "هزینه", size: "sm", metric: { id: "fin.expense", view: "kpi" } },
    { id: "k4", title: "پس‌انداز (جریان خالص)", size: "sm", metric: { id: "fin.net", view: "kpi" } },
    { id: "ie", title: "درآمد و هزینه", size: "lg", render: ({ range }) => <IncomeVsExpense range={range} /> },
    { id: "bal", title: "مانده حساب‌ها", size: "md", render: () => <AccountBalances /> },
    { id: "cash", title: "جریان نقدینگی", size: "md", metric: { id: "fin.net", view: "line" } },
    { id: "cat", title: "هزینه به تفکیک دسته", size: "md", metric: { id: "fin.expenseByCategory", view: "pie" } },
    { id: "budget", title: "بودجه مصرف‌شده", size: "md", render: () => <BudgetUse /> },
    { id: "nw", title: "روند خالص دارایی", size: "md", metric: { id: "fin.networth", view: "line" } },
    { id: "due", title: "اقساط نزدیک", size: "md", render: () => <DueSoon /> },
  ],
  health: [
    { id: "k1", title: "میانگین قند خون", size: "sm", metric: { id: "health.glucoseAvg", view: "kpi" } },
    { id: "k2", title: "قند در محدوده هدف", size: "sm", metric: { id: "health.glucoseInRange", view: "kpi" } },
    { id: "k3", title: "تعداد اندازه‌گیری", size: "sm", metric: { id: "health.glucoseCount", view: "kpi" } },
    { id: "k4", title: "وزن", size: "sm", metric: { id: "health.weight", view: "kpi" } },
    { id: "gl", title: "روند قند خون", size: "lg", render: ({ range }) => <GlucoseTrend range={range} /> },
    { id: "hb", title: "HbA1c", size: "md", metric: { id: "health.hba1c", view: "line" } },
    { id: "w", title: "روند وزن", size: "md", metric: { id: "health.weight", view: "line" } },
    { id: "avg", title: "میانگین روزانه قند", size: "md", metric: { id: "health.glucoseAvg", view: "bar" } },
  ],
  habits: [
    { id: "k1", title: "تکمیل عادت‌ها", size: "sm", metric: { id: "habits.completion", view: "kpi" } },
    { id: "k2", title: "انجام‌شده", size: "sm", metric: { id: "habits.done", view: "kpi" } },
    { id: "k3", title: "بهترین استمرار", size: "sm", metric: { id: "habits.bestStreak", view: "kpi" } },
    { id: "lvl", title: "XP و سطح", size: "sm", render: () => <LevelCard /> },
    { id: "today", title: "امروز (ساده)", size: "md", render: () => <HabitsToday />, hidden: true },
    { id: "trend", title: "درصد تکمیل", size: "md", metric: { id: "habits.completion", view: "line" } },
    { id: "cnt", title: "تعداد انجام روزانه", size: "md", metric: { id: "habits.done", view: "bar" } },
  ],
  goals: [
    { id: "k1", title: "اهداف فعال", size: "sm", metric: { id: "goals.active", view: "kpi" } },
    { id: "k2", title: "تکمیل‌شده", size: "sm", metric: { id: "goals.completed", view: "kpi" } },
    { id: "k3", title: "پیشرفت کلی", size: "sm", metric: { id: "goals.progress", view: "kpi" } },
    { id: "dl", title: "مهلت‌های نزدیک", size: "md", render: () => <GoalDeadlines /> },
    { id: "list", title: "فهرست اهداف فعال", size: "md", metric: { id: "goals.list", view: "list" } },
  ],
  learning: [
    { id: "k1", title: "ساعات مطالعه", size: "sm", metric: { id: "learn.hours", view: "kpi" } },
    { id: "k2", title: "موضوعات تکمیل‌شده", size: "sm", metric: { id: "learn.topics", view: "kpi" } },
    { id: "k3", title: "یادداشت‌های جدید", size: "sm", metric: { id: "learn.notes", view: "kpi" } },
    { id: "bar", title: "مطالعه روزانه", size: "lg", metric: { id: "learn.hours", view: "bar" } },
    { id: "skill", title: "مطالعه به تفکیک مهارت", size: "md", render: ({ range }) => <StudyBySkill range={range} /> },
  ],
  tasks: [
    { id: "k1", title: "تکمیل‌شده", size: "sm", metric: { id: "tasks.completed", view: "kpi" } },
    { id: "k2", title: "باقی‌مانده", size: "sm", metric: { id: "tasks.remaining", view: "kpi" } },
    { id: "k3", title: "درصد تکمیل", size: "sm", metric: { id: "tasks.completion", view: "kpi" } },
    { id: "line", title: "عملکرد", size: "lg", metric: { id: "tasks.completed", view: "bar" } },
    { id: "pie", title: "وضعیت وظایف", size: "md", metric: { id: "tasks.byStatus", view: "pie" } },
  ],
};
