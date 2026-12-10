import type { Data } from "./db/types";
import { store } from "./db/store";
import { today } from "./lib/jalali";
import { indexLogs, streakReachedDate } from "@/modules/habits/logic";

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  /** تاریخ کسب (ISO) یا null اگر هنوز کسب نشده؛ تابعی خالص از روی داده‌ها */
  evaluate: (d: Data) => string | null;
}

const nth = (dates: (string | undefined)[], n: number) => {
  const s = dates.filter((x): x is string => !!x).map((x) => x.slice(0, 10)).sort();
  return s.length >= n ? s[n - 1] : null;
};
const habitStreak = (n: number) => (d: Data) => {
  const idx = indexLogs(d.habitLogs);
  const ds = d.habits.map((h) => streakReachedDate(h, idx, n)).filter((x): x is string => !!x).sort();
  return ds[0] ?? null;
};
const studyHours = (h: number) => (d: Data) => {
  const logs = [...d.studyLogs].sort((a, b) => (a.date < b.date ? -1 : 1));
  let acc = 0;
  for (const l of logs) { acc += l.minutes; if (acc >= h * 60) return l.date; }
  return null;
};
const doneTasks = (d: Data) => d.tasks.filter((t) => t.status === "done").map((t) => t.completedAt);

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "first_task", title: "اولین قدم", description: "تکمیل اولین وظیفه", icon: "✅", evaluate: (d) => nth(doneTasks(d), 1) },
  { key: "tasks_10", title: "در جریان کار", description: "تکمیل ۱۰ وظیفه", icon: "⚡", evaluate: (d) => nth(doneTasks(d), 10) },
  { key: "tasks_100", title: "صدتایی‌ها", description: "تکمیل ۱۰۰ وظیفه", icon: "🏆", evaluate: (d) => nth(doneTasks(d), 100) },
  { key: "habit_7", title: "یک هفته پایداری", description: "انجام یک عادت برای ۷ روز متوالی", icon: "🔥", evaluate: habitStreak(7) },
  { key: "habit_30", title: "عادت ساز", description: "انجام یک عادت برای ۳۰ روز متوالی", icon: "💎", evaluate: habitStreak(30) },
  { key: "first_goal", title: "هدف‌گذار موفق", description: "تکمیل اولین هدف", icon: "🎯", evaluate: (d) => nth(d.goals.filter((g) => g.status === "completed").map((g) => g.completedAt ?? g.updatedAt), 1) },
  { key: "health_30", title: "مراقب سلامت", description: "ثبت اطلاعات سلامت در ۳۰ روز مختلف", icon: "❤️", evaluate: (d) => { const s = new Set([...d.glucose.map((x) => x.date), ...d.body.map((x) => x.date), ...d.hba1c.map((x) => x.date)]); return nth([...s], 30); } },
  { key: "study_10", title: "دانش‌آموز مشتاق", description: "مطالعه به مدت ۱۰ ساعت", icon: "📘", evaluate: studyHours(10) },
  { key: "study_100", title: "یادگیرنده مادام‌العمر", description: "مطالعه به مدت ۱۰۰ ساعت", icon: "🎓", evaluate: studyHours(100) },
  { key: "notes_10", title: "دانش‌نگار", description: "ثبت ۱۰ یادداشت", icon: "📝", evaluate: (d) => nth(d.notes.map((n) => n.createdAt), 10) },
  { key: "finance_tx_50", title: "حسابدار دقیق", description: "ثبت ۵۰ تراکنش مالی", icon: "💰", evaluate: (d) => nth(d.transactions.map((t) => t.date), 50) },
];

export interface AchievementState extends AchievementDef { earnedAt: string | null }

export function achievementStates(d: Data): AchievementState[] {
  return ACHIEVEMENTS.map((a) => {
    const saved = d.achievements.find((x) => x.key === a.key);
    return { ...a, earnedAt: saved?.earnedAt ?? a.evaluate(d) };
  });
}

/** ثبت ماندگار دستاوردهای تازه کسب‌شده (شناسهٔ ثابت؛ حذف داده‌های بعدی دستاورد را از بین نمی‌برد) */
export async function persistAchievements(d: Data) {
  for (const a of ACHIEVEMENTS) {
    if (d.achievements.some((x) => x.key === a.key)) continue;
    const at = a.evaluate(d);
    if (at && at <= today()) await store.create("achievements", { key: a.key, earnedAt: at }, `ach_${a.key}`);
  }
}
