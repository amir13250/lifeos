import type { AppPrefs, Data } from "@/core/db/types";
import { METRIC_MAP, formatMetric, type MetricCtx } from "@/core/metrics";
import { LIFE_WEIGHTS, computeLifeScore, lifeScoreSeries } from "@/core/lifeScore";
import { buildFeed, FEED_LABELS } from "@/core/calendarFeed";
import { fa, fmtMoney, fmtNum, fmtPct, fmtDuration } from "@/core/lib/fa";
import { formatJ, today } from "@/core/lib/jalali";
import { inRange, previousRange, rangeDays, type DateRange } from "@/core/lib/ranges";
import { pctChange, sum } from "@/core/lib/utils";
import type { ReportDef, ReportStat } from "@/core/ui/report";
import { accountBalances, budgetStatus, debtStats, holdingStats, makeConverter } from "../finance/logic";
import { goalProgress, skillProgress } from "../goals/logic";
import { dayCompletion, indexLogs, streakInfo, totalXp, levelInfo } from "../habits/logic";
import { PRIORITY_LABEL, STATUS_LABEL } from "../tasks/logic";
import { glucoseStats, kindLabel, outOfRange } from "../health/logic";

export type ReportKey = "life" | "finance" | "health" | "habits" | "goals" | "learning" | "tasks" | "calendar";
const now = () => new Date().toISOString();

function metricStat(id: string, ctx: MetricCtx, cmp?: DateRange, label?: string, inverse?: boolean): ReportStat {
  const m = METRIC_MAP.get(id)!;
  const cur = m.scalar?.(ctx) ?? null;
  const prev = cmp ? m.scalar?.({ ...ctx, range: cmp }) ?? null : undefined;
  return { label: label ?? m.title, value: cur == null ? "—" : formatMetric(cur, m.unit, ctx.base), delta: prev === undefined ? undefined : pctChange(cur, prev), sub: prev != null ? `قبل: ${formatMetric(prev, m.unit, ctx.base)}` : undefined, inverse };
}
const seriesChart = (id: string, ctx: MetricCtx, title: string, kind: "line" | "bar" | "area" = "area") => {
  const m = METRIC_MAP.get(id)!;
  return { title, kind, data: m.series?.(ctx) ?? [], series: [{ key: "value", name: m.title }], fmt: (n: number) => formatMetric(n, m.unit, ctx.base) };
};
const D = (d?: string) => (d ? formatJ(d) : "—");

export function buildDoctorReport(data: Data, range: DateRange, prefs: AppPrefs): ReportDef {
  const list = data.glucose.filter((g) => inRange(g.date, range)).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  const st = glucoseStats(list, prefs.glucoseMin, prefs.glucoseMax);
  const row = (g: (typeof list)[number]) => [D(g.date), fa(g.time), kindLabel(g.kind), g.value, outOfRange(g.value, prefs.glucoseMin, prefs.glucoseMax) ? (g.value < prefs.glucoseMin ? "پایین‌تر از هدف" : "بالاتر از هدف") : "در محدوده", g.note ?? ""];
  const cols = ["تاریخ", "ساعت", "نوع اندازه‌گیری", "مقدار (mg/dL)", "وضعیت", "توضیحات"];
  const sel = (kinds: string[]) => list.filter((g) => kinds.includes(g.kind)).map(row);
  return {
    title: "گزارش قند خون برای پزشک",
    range,
    generatedAt: now(),
    stats: [
      { label: "تعداد اندازه‌گیری‌ها", value: fa(st.count) },
      { label: "میانگین", value: st.avg == null ? "—" : `${fmtNum(st.avg)} mg/dL` },
      { label: "حداقل", value: st.min == null ? "—" : fmtNum(st.min) },
      { label: "حداکثر", value: st.max == null ? "—" : fmtNum(st.max) },
      { label: "محدودهٔ هدف شخصی", value: `${fa(prefs.glucoseMin)} تا ${fa(prefs.glucoseMax)} mg/dL` },
      { label: "خارج از محدودهٔ هدف", value: `${fa(st.outCount)} مورد`, sub: st.inRangePct == null ? undefined : `${fmtPct(st.inRangePct)} در محدوده` },
      { label: "میانگین ناشتا", value: st.fastingAvg == null ? "—" : fmtNum(st.fastingAvg) },
      { label: "میانگین بعد از غذا", value: st.afterMealAvg == null ? "—" : fmtNum(st.afterMealAvg) },
    ],
    charts: [{ title: "نمودار روند قند خون (ناحیهٔ سبز: محدودهٔ هدف)", kind: "line", data: list.map((g) => ({ label: `${formatJ(g.date, "dayMonth")} ${fa(g.time)}`, value: g.value })), series: [{ key: "value", name: "قند خون", color: "#ef4468" }], refArea: { y1: prefs.glucoseMin, y2: prefs.glucoseMax } }],
    tables: [
      { title: "تمام اندازه‌گیری‌ها", columns: cols, rows: list.map(row) },
      { title: "مقادیر ناشتا", columns: cols, rows: sel(["fasting"]) },
      { title: "قبل از غذا", columns: cols, rows: sel(["before_meal"]) },
      { title: "بعد از غذا", columns: cols, rows: sel(["after_meal"]) },
      { title: "اندازه‌گیری‌های شبانه و تصادفی", columns: cols, rows: sel(["night", "random"]) },
      { title: "بعد از ورزش و موارد خاص", columns: cols, rows: sel(["after_exercise", "special"]) },
      { title: "مقادیر خارج از محدودهٔ هدف", columns: cols, rows: list.filter((g) => outOfRange(g.value, prefs.glucoseMin, prefs.glucoseMax)).map(row) },
      { title: "نتایج آزمایشگاهی HbA1c در بازه", columns: ["تاریخ آزمایش", "HbA1c (٪)", "توضیحات"], rows: data.hba1c.filter((h) => inRange(h.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((h) => [D(h.date), h.value, h.note ?? ""]) },
    ],
    notes: ["این گزارش از اندازه‌گیری‌های دستی ثبت‌شده توسط کاربر تهیه شده و تفسیر درمانی ندارد.", "مقادیر نسبت به محدودهٔ هدف شخصی کاربر (تعیین‌شده در تنظیمات) سنجیده شده‌اند."],
  };
}

export function buildReport(key: ReportKey, data: Data, prefs: AppPrefs, range: DateRange, compare = false): ReportDef {
  const conv = makeConverter(data.rates, prefs.baseCurrency);
  const ctx: MetricCtx = { data, range, base: prefs.baseCurrency, prefs, conv, now: today() };
  const cmp = compare ? previousRange("custom", range) : undefined;
  const base = prefs.baseCurrency;
  const def: ReportDef = { title: "", range, compare: cmp, stats: [], tables: [], generatedAt: now(), charts: [] };
  const S = (id: string, label?: string, inverse?: boolean) => metricStat(id, ctx, cmp, label, inverse);

  switch (key) {
    case "life": {
      const res = computeLifeScore({ data, prefs, conv }, range);
      const prev = cmp ? computeLifeScore({ data, prefs, conv }, cmp) : null;
      def.title = "گزارش امتیاز زندگی";
      def.stats = [
        { label: "امتیاز زندگی", value: res.score == null ? "داده کافی نیست" : `${fa(res.score)} از ۱۰۰`, delta: prev ? pctChange(res.score, prev.score) : undefined },
        { label: "ماژول‌های مشارکت‌کننده", value: `${fa(res.contributing)} از ${fa(res.total)}` },
        { label: "نقاط قوت", value: res.strengths.join("، ") || "—" },
        { label: "نیازمند توجه", value: res.attention.join("، ") || "—" },
      ];
      def.charts = [
        { title: "روند امتیاز (میانگین متحرک ۷ روزه)", kind: "area", data: lifeScoreSeries({ data, prefs, conv, now: range.to }, Math.min(30, rangeDays(range))).filter((p) => p.score != null).map((p) => ({ label: formatJ(p.date, "dayMonth"), value: p.score })), series: [{ key: "value", name: "امتیاز" }] },
        { title: "امتیاز هر ماژول", kind: "bar", data: res.modules.filter((m) => m.score != null).map((m) => ({ label: m.title, value: Math.round(m.score!) })), series: [{ key: "value", name: "امتیاز", color: "#14b57e" }] },
      ];
      def.tables = [{ title: "جزئیات ماژول‌ها", columns: ["ماژول", "وزن", "امتیاز", "سهم در امتیاز نهایی", "وضعیت"], rows: res.modules.map((m) => [m.title, `${fa(LIFE_WEIGHTS[m.id] * 100)}٪`, m.score == null ? "—" : Math.round(m.score), m.score == null ? "—" : `${fa(Math.round(m.share))}٪`, m.score == null ? `کنار گذاشته شد: ${m.reason ?? "داده کافی نیست"}` : "محاسبه شد"]) }];
      def.notes = ["امتیاز میانگین وزنی ماژول‌های دارای داده کافی است؛ نبود داده به‌منزلهٔ امتیاز صفر نیست."];
      break;
    }
    case "finance": {
      def.title = "گزارش مالی";
      def.stats = [S("fin.income"), S("fin.expense", undefined, true), S("fin.net"), S("fin.savingsRate"), S("fin.networth"), S("fin.budget", undefined, true)];
      def.charts = [seriesChart("fin.income", ctx, "درآمد", "bar"), seriesChart("fin.expense", ctx, "هزینه", "bar"), seriesChart("fin.net", ctx, "جریان نقدینگی خالص", "area"), { title: "هزینه به تفکیک دسته", kind: "pie", slices: (METRIC_MAP.get("fin.expense")!.breakdown!(ctx)).map((p) => ({ name: p.label, value: p.value })), fmt: (n) => fmtMoney(n, base) }];
      const an = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";
      const bal = accountBalances(data.accounts, data.transactions);
      def.tables = [
        { title: "تراکنش‌ها", columns: ["تاریخ", "نوع", "حساب", "دسته", "مبلغ", "ارز", "توضیحات"], rows: data.transactions.filter((t) => inRange(t.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => [D(t.date), t.type === "income" ? "درآمد" : t.type === "expense" ? "هزینه" : "انتقال", t.type === "transfer" ? `${an(t.accountId)} ← ${an(t.toAccountId)}` : an(t.accountId), data.categories.find((c) => c.id === t.categoryId)?.name ?? "—", t.amount, t.currency, t.note ?? ""]) },
        { title: "مانده حساب‌ها", columns: ["حساب", "ارز", "موجودی"], rows: data.accounts.map((a) => [a.name, a.currency, bal.get(a.id) ?? 0]) },
        { title: "بودجه‌ها (دورهٔ جاری)", columns: ["بودجه", "سقف", "هزینه", "مانده", "درصد مصرف"], rows: data.budgets.map((b) => { const s = budgetStatus(b, data.transactions, conv); return [`${data.categories.find((c) => c.id === b.categoryId)?.name ?? "کل"} (${b.scope === "monthly" ? "ماهانه" : "هفتگی"})`, Math.round(s.limit), Math.round(s.spent), Math.round(s.remaining), `${fa(Math.round(s.pct))}٪`]; }) },
        { title: "سرمایه‌گذاری‌ها", columns: ["دارایی", "مقدار", "میانگین خرید", "قیمت فعلی", "ارزش", "سود/زیان تحقق‌نیافته", "تحقق‌یافته"], rows: data.holdings.map((h) => { const s = holdingStats(h, data.trades); return [h.name, s.qty, Math.round(s.avgCost), h.currentPrice, Math.round(s.value), Math.round(s.unrealized), Math.round(s.realized)]; }) },
        { title: "بدهی و اقساط", columns: ["عنوان", "نوع", "مانده", "پرداخت‌شده (٪)", "سررسید بعدی"], rows: data.debts.map((d) => { const s = debtStats(d, data.debtPayments); return [d.title, d.kind === "loan" ? "وام" : d.kind === "debt" ? "بدهی" : "طلب", Math.round(s.remaining), `${fa(Math.round(s.pct))}٪`, D(s.nextDue)]; }) },
        { title: "اهداف مالی", columns: ["هدف", "مبلغ هدف", "جمع‌شده", "درصد"], rows: data.finGoals.map((g) => { const c = sum(data.finDeposits.filter((d) => d.goalId === g.id).map((d) => d.amount)); return [g.title, g.target, c, `${fa(Math.round((c / g.target) * 100))}٪`]; }) },
      ];
      break;
    }
    case "health": {
      const g = glucoseStats(data.glucose.filter((x) => inRange(x.date, range)), prefs.glucoseMin, prefs.glucoseMax);
      def.title = "گزارش سلامت";
      def.stats = [S("health.glucoseAvg", undefined, true), S("health.glucoseCount"), S("health.glucoseInRange"), S("health.weight", undefined, true), S("health.hba1c", undefined, true), { label: "قند: حداقل / حداکثر", value: g.min == null ? "—" : `${fa(g.min)} / ${fa(g.max!)}` }];
      def.charts = [seriesChart("health.glucoseAvg", ctx, "میانگین قند خون", "line"), seriesChart("health.weight", ctx, "وزن", "line")];
      def.tables = [
        { title: "قند خون", columns: ["تاریخ", "ساعت", "نوع", "مقدار", "توضیحات"], rows: data.glucose.filter((x) => inRange(x.date, range)).sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1)).map((x) => [D(x.date), fa(x.time), kindLabel(x.kind), x.value, x.note ?? ""]) },
        { title: "HbA1c", columns: ["تاریخ", "مقدار (٪)", "توضیحات"], rows: data.hba1c.filter((x) => inRange(x.date, range)).map((x) => [D(x.date), x.value, x.note ?? ""]) },
        { title: "وزن و ترکیب بدن", columns: ["تاریخ", "وزن", "چربی ٪", "عضله", "آب ٪", "کمر", "باسن"], rows: data.body.filter((x) => inRange(x.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => [D(x.date), x.weight ?? null, x.fat ?? null, x.muscle ?? null, x.water ?? null, x.waist ?? null, x.hip ?? null]) },
      ];
      break;
    }
    case "habits": {
      const idx = indexLogs(data.habitLogs);
      def.title = "گزارش عادت‌ها";
      const xp = totalXp(data.habits, data.habitLogs);
      def.stats = [S("habits.completion"), S("habits.done"), S("habits.bestStreak"), { label: "XP و سطح", value: `${fa(xp)} XP • سطح ${fa(levelInfo(xp).level)}` }];
      def.charts = [seriesChart("habits.completion", ctx, "درصد تکمیل", "area"), seriesChart("habits.done", ctx, "تعداد انجام", "bar")];
      def.tables = [{ title: "عملکرد عادت‌ها", columns: ["عادت", "اولویت", "استمرار فعلی", "بهترین استمرار", "موفق در بازه", "برنامه‌ریزی‌شده در بازه", "درصد موفقیت"], rows: data.habits.map((h) => {
        const s = streakInfo(h, idx);
        let sched = 0, done = 0;
        for (let d = range.from; d <= range.to && d <= today(); d = formatNext(d)) { const c = dayCompletion([h], d, idx); sched += c.scheduled; done += c.done; }
        return [`${h.icon} ${h.name}`, PRIORITY_LABEL[h.priority === "high" ? "high" : h.priority === "low" ? "low" : "medium"], `${fa(s.current)} ${s.unit}`, `${fa(s.best)} ${s.unit}`, done, sched, sched ? `${fa(Math.round((done / sched) * 100))}٪` : "—"];
      }) }];
      break;
    }
    case "goals": {
      def.title = "گزارش اهداف";
      def.stats = [S("goals.active"), S("goals.completed"), S("goals.progress")];
      def.charts = [{ title: "پیشرفت اهداف فعال", kind: "bar", data: data.goals.filter((g) => g.status === "active").map((g) => ({ label: g.title, value: Math.round(goalProgress(g, data)) })), series: [{ key: "value", name: "پیشرفت ٪", color: "#e056c1" }] }];
      def.tables = [
        { title: "اهداف", columns: ["هدف", "وضعیت", "اولویت", "مهلت", "پیشرفت ٪"], rows: data.goals.map((g) => [g.title, g.status === "active" ? "فعال" : g.status === "completed" ? "تکمیل‌شده" : g.status === "paused" ? "متوقف" : "لغوشده", PRIORITY_LABEL[g.priority], D(g.deadline), Math.round(goalProgress(g, data))]) },
        { title: "مراحل", columns: ["هدف", "مرحله", "پایان", "وضعیت", "پیشرفت ٪"], rows: data.milestones.map((m) => [data.goals.find((g) => g.id === m.goalId)?.title ?? "—", m.title, D(m.endDate), m.status === "done" ? "انجام‌شده" : m.status === "doing" ? "در حال انجام" : "انجام‌نشده", m.status === "done" ? 100 : m.progress])},
      ];
      break;
    }
    case "learning": {
      def.title = "گزارش یادگیری";
      def.stats = [S("learn.hours"), S("learn.topics"), S("learn.notes"), { label: "مهارت‌های فعال", value: fa(data.skills.filter((s) => s.status === "active").length) }];
      def.charts = [seriesChart("learn.hours", ctx, "ساعات مطالعه", "bar"), { title: "مطالعه به تفکیک مهارت (ساعت)", kind: "pie", slices: METRIC_MAP.get("learn.hours")!.breakdown!(ctx).map((p) => ({ name: p.label, value: p.value })), fmt: (n) => fmtNum(n, 1) + " ساعت" }];
      def.tables = [
        { title: "زمان‌های مطالعه", columns: ["تاریخ", "مهارت", "موضوع", "مدت", "توضیحات"], rows: data.studyLogs.filter((l) => inRange(l.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1)).map((l) => [D(l.date), data.skills.find((s) => s.id === l.skillId)?.title ?? "—", data.topics.find((t) => t.id === l.topicId)?.title ?? "—", fmtDuration(l.minutes), l.note ?? ""]) },
        { title: "پیشرفت مهارت‌ها", columns: ["مهارت", "وضعیت", "سطح فعلی", "سطح هدف", "پیشرفت ٪", "موضوعات"], rows: data.skills.map((s) => [s.title, s.status === "active" ? "فعال" : s.status === "done" ? "تکمیل" : "متوقف", s.level, s.targetLevel, Math.round(skillProgress(s.id, data)), `${fa(data.topics.filter((t) => t.skillId === s.id && t.done).length)}/${fa(data.topics.filter((t) => t.skillId === s.id).length)}`]) },
      ];
      break;
    }
    case "tasks": {
      def.title = "گزارش وظایف";
      def.stats = [S("tasks.completed"), S("tasks.completion"), S("tasks.remaining", undefined, true)];
      def.charts = [seriesChart("tasks.completed", ctx, "وظایف تکمیل‌شده", "bar"), { title: "وضعیت وظایف", kind: "pie", slices: METRIC_MAP.get("tasks.byStatus")!.breakdown!(ctx).map((p) => ({ name: p.label, value: p.value })) }];
      def.tables = [{ title: "وظایف", columns: ["عنوان", "وضعیت", "اولویت", "مهلت", "تاریخ تکمیل", "زمان صرف‌شده (دقیقه)"], rows: data.tasks.filter((t) => inRange(t.due, range) || inRange(t.completedAt?.slice(0, 10), range)).sort((a, b) => ((a.due ?? "") < (b.due ?? "") ? -1 : 1)).map((t) => [t.title, STATUS_LABEL[t.status], PRIORITY_LABEL[t.priority], D(t.due), D(t.completedAt?.slice(0, 10)), t.spentMin ?? null]) }];
      break;
    }
    case "calendar": {
      const feed = buildFeed(data, range, base).filter((i) => i.kind !== "habit").sort((a, b) => (a.date + (a.start ?? "") < b.date + (b.start ?? "") ? -1 : 1));
      def.title = "گزارش تقویم";
      def.stats = [S("cal.events"), { label: "کل موارد تقویم در بازه", value: fa(feed.length) }];
      def.charts = [seriesChart("cal.events", ctx, "رویدادهای شخصی", "bar")];
      def.tables = [{ title: "موارد تقویم", columns: ["تاریخ", "ساعت", "نوع", "عنوان"], rows: feed.map((i) => [D(i.date), i.start ? `${fa(i.start)}${i.end ? " تا " + fa(i.end) : ""}` : "تمام‌روز", FEED_LABELS[i.kind], i.title]) }];
      break;
    }
  }
  return def;
}

function formatNext(d: string) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
