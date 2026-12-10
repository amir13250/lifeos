import type { Data } from "./db/types";
import { addDays, eachDay, minToTime, timeToMin, weekdayIndex, today } from "./lib/jalali";
import { fa, fmtMoney } from "./lib/fa";
import type { DateRange } from "./lib/ranges";
import { debtDueDates, makeConverter, occurrences } from "@/modules/finance/logic";
import { dayCompletion, indexLogs } from "@/modules/habits/logic";

export type FeedKind = "task" | "block" | "goal" | "milestone" | "study" | "habit" | "finance" | "debt" | "event" | "review";
export const FEED_LABELS: Record<FeedKind, string> = { task: "وظایف", block: "بلوک زمانی", goal: "اهداف", milestone: "مراحل اهداف", study: "برنامه یادگیری", habit: "عادت‌ها", finance: "سررسید مالی", debt: "اقساط", event: "رویداد شخصی", review: "مرور موضوعات" };
export const FEED_COLORS: Record<FeedKind, string> = { task: "#6d5efc", block: "#2f9bff", goal: "#e056c1", milestone: "#8b5cf6", study: "#0ea5a4", habit: "#f5a524", finance: "#14b57e", debt: "#ef4468", event: "#f97316", review: "#64748b" };

export interface FeedItem {
  id: string;
  kind: FeedKind;
  title: string;
  date: string;
  endDate?: string;
  start?: string;
  end?: string;
  color: string;
  href: string;
  /** قابل جابه‌جایی با Drag & Drop */
  editable?: { col: "events" | "tasks"; id: string };
  done?: boolean;
  allDay: boolean;
  meta?: string;
}

export function buildFeed(d: Data, range: DateRange, base: string, now = today()): FeedItem[] {
  const out: FeedItem[] = [];
  const push = (i: Omit<FeedItem, "color" | "allDay"> & { color?: string; allDay?: boolean }) =>
    out.push({ ...i, color: i.color ?? FEED_COLORS[i.kind], allDay: i.allDay ?? !i.start });
  const inR = (x?: string, y?: string) => !!x && x <= range.to && (y ?? x) >= range.from;

  for (const t of d.tasks) {
    if (t.status === "archived") continue;
    if (t.blockDate && inR(t.blockDate)) push({ id: "b" + t.id, kind: "block", title: t.title, date: t.blockDate, start: t.blockStart, end: t.blockEnd, href: "/tasks", editable: { col: "tasks", id: t.id }, done: t.status === "done" });
    else if (t.due && inR(t.due)) push({ id: "t" + t.id, kind: "task", title: t.title, date: t.due, href: "/tasks", editable: { col: "tasks", id: t.id }, done: t.status === "done" });
  }
  for (const g of d.goals) if (g.status === "active" && g.deadline && inR(g.deadline)) push({ id: "g" + g.id, kind: "goal", title: `مهلت هدف: ${g.title}`, date: g.deadline, href: "/goals/list" });
  for (const m of d.milestones) {
    const dt = m.endDate ?? m.startDate;
    if (dt && inR(dt)) push({ id: "m" + m.id, kind: "milestone", title: m.title, date: dt, href: "/goals/list", done: m.status === "done" });
  }
  for (const t of d.topics) if (t.reviewDate && inR(t.reviewDate)) push({ id: "r" + t.id, kind: "review", title: `مرور: ${t.title}`, date: t.reviewDate, href: "/learning/skills" });
  const skill = new Map(d.skills.map((s) => [s.id, s.title]));
  const topic = new Map(d.topics.map((s) => [s.id, s.title]));
  for (const day of eachDay(range.from, range.to)) {
    const wd = weekdayIndex(day);
    for (const p of d.studyPlans) {
      if (p.weekday !== wd) continue;
      push({ id: `s${p.id}${day}`, kind: "study", title: `${skill.get(p.skillId) ?? "مطالعه"}${p.topicId ? " - " + (topic.get(p.topicId) ?? "") : ""}`, date: day, start: p.startTime, end: p.startTime ? minToTime(timeToMin(p.startTime) + p.minutes) : undefined, href: "/learning/planner", meta: `${fa(p.minutes)} دقیقه` });
    }
  }
  if (d.habits.length) {
    const idx = indexLogs(d.habitLogs);
    for (const day of eachDay(range.from, range.to)) {
      const c = dayCompletion(d.habits, day, idx, now);
      if (c.scheduled) push({ id: "h" + day, kind: "habit", title: `عادت‌ها: ${fa(c.done)} از ${fa(c.scheduled)}`, date: day, href: "/habits", done: c.done === c.scheduled });
    }
  }
  const conv = makeConverter(d.rates, base);
  void conv;
  for (const r of d.recurring) for (const dt of occurrences(r, range.from, range.to)) push({ id: `f${r.id}${dt}`, kind: "finance", title: `${r.title} (${fmtMoney(r.amount, r.currency)})`, date: dt, href: "/finance/recurring", meta: r.direction === "income" ? "درآمد" : "پرداخت" });
  for (const x of d.debts) for (const dt of debtDueDates(x, d.debtPayments, range)) push({ id: `d${x.id}${dt}`, kind: "debt", title: `قسط ${x.title}`, date: dt, href: "/finance/debts", meta: x.installmentAmount ? fmtMoney(x.installmentAmount, x.currency) : undefined });
  for (const f of d.finGoals) if (f.targetDate && inR(f.targetDate)) push({ id: "fg" + f.id, kind: "goal", title: `هدف مالی: ${f.title}`, date: f.targetDate, href: "/finance/goals" });
  for (const e of d.events) if (inR(e.date, e.endDate)) push({ id: "e" + e.id, kind: "event", title: e.title, date: e.date, endDate: e.endDate, start: e.allDay ? undefined : e.start, end: e.allDay ? undefined : e.end, color: e.color, href: "/calendar", editable: { col: "events", id: e.id }, allDay: e.allDay });
  return out;
}

export function itemsOnDay(items: FeedItem[], day: string): FeedItem[] {
  return items
    .filter((i) => i.date <= day && (i.endDate ?? i.date) >= day)
    .sort((a, b) => (a.start ?? "00:00").localeCompare(b.start ?? "00:00"));
}
export const shiftDate = addDays;
