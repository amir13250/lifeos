import type { Rec, Task } from "@/core/db/types";
import { store } from "@/core/db/store";
import { addDays, addJMonths, today } from "@/core/lib/jalali";

export const PRIORITY_LABEL: Record<Task["priority"], string> = { low: "کم", medium: "متوسط", high: "زیاد", urgent: "فوری" };
export const PRIORITY_TONE: Record<Task["priority"], "neutral" | "info" | "warn" | "bad"> = { low: "neutral", medium: "info", high: "warn", urgent: "bad" };
export const STATUS_LABEL: Record<Task["status"], string> = { todo: "انجام نشده", doing: "در حال انجام", done: "انجام شده", archived: "آرشیو" };

function nextDate(d: string, rec: Task["recurrence"]) {
  return rec === "daily" ? addDays(d, 1) : rec === "weekly" ? addDays(d, 7) : addJMonths(d, 1);
}

/** تکمیل/بازگشایی وظیفه؛ در وظایف تکرارشونده نمونهٔ بعدی ساخته می‌شود */
export async function setTaskDone(t: Rec<Task>, done: boolean) {
  if (done) {
    await store.update("tasks", t.id, { status: "done", completedAt: new Date().toISOString() });
    if (t.recurrence !== "none") {
      const base = t.due ?? t.blockDate ?? today();
      const shift = (x?: string) => (x ? nextDate(x, t.recurrence) : undefined);
      await store.create("tasks", {
        title: t.title, description: t.description, startDate: shift(t.startDate), due: nextDate(base, t.recurrence), priority: t.priority, category: t.category, status: "todo",
        goalId: t.goalId, skillId: t.skillId, project: t.project, subtasks: t.subtasks.map((s) => ({ ...s, done: false })), estimateMin: t.estimateMin, recurrence: t.recurrence,
        blockDate: shift(t.blockDate), blockStart: t.blockStart, blockEnd: t.blockEnd, note: t.note,
      });
    }
  } else {
    await store.update("tasks", t.id, { status: "todo", completedAt: undefined });
  }
}
