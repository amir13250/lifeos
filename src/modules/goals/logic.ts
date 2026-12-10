import type { Data, Goal, Rec } from "@/core/db/types";
import { clamp, sum } from "@/core/lib/utils";
import { diffDays, today } from "@/core/lib/jalali";
import { indexLogs, streakInfo } from "../habits/logic";

export function skillProgress(skillId: string, data: Pick<Data, "topics">) {
  const t = data.topics.filter((x) => x.skillId === skillId);
  return t.length ? (t.filter((x) => x.done).length / t.length) * 100 : 0;
}

/** پیشرفت هدف (۰ تا ۱۰۰). حالت‌های خودکار از داده‌های سایر ماژول‌ها خوانده می‌شوند؛ هیچ داده‌ای دوباره ثبت نمی‌شود. */
export function goalProgress(g: Rec<Goal>, data: Data): number {
  if (g.status === "completed") return 100;
  switch (g.progressMode) {
    case "milestones": {
      const ms = data.milestones.filter((m) => m.goalId === g.id);
      return ms.length ? sum(ms.map((m) => (m.status === "done" ? 100 : m.progress || 0))) / ms.length : 0;
    }
    case "finGoal": {
      const fg = data.finGoals.find((x) => x.id === g.linkId);
      if (!fg || !fg.target) return 0;
      return clamp((sum(data.finDeposits.filter((d) => d.goalId === fg.id).map((d) => d.amount)) / fg.target) * 100, 0, 100);
    }
    case "weight": {
      const ws = data.body.filter((b) => b.weight != null).sort((a, b) => (a.date < b.date ? -1 : 1));
      if (!ws.length || g.weightTarget == null) return 0;
      const start = g.weightStart ?? ws[0].weight!;
      const cur = ws[ws.length - 1].weight!;
      if (start === g.weightTarget) return 100;
      return clamp(((start - cur) / (start - g.weightTarget)) * 100, 0, 100);
    }
    case "skill":
      return g.linkId ? skillProgress(g.linkId, data) : 0;
    case "habit": {
      const h = data.habits.find((x) => x.id === g.linkId);
      if (!h || !g.targetValue) return 0;
      return clamp((streakInfo(h, indexLogs(data.habitLogs)).current / g.targetValue) * 100, 0, 100);
    }
    case "tasks": {
      const ts = data.tasks.filter((t) => t.goalId === g.id && t.status !== "archived");
      return ts.length ? (ts.filter((t) => t.status === "done").length / ts.length) * 100 : 0;
    }
    default:
      return g.manualProgress || 0;
  }
}

export function goalState(g: Rec<Goal>, progress: number, now = today()): "completed" | "overdue" | "soon" | "active" | "paused" | "cancelled" {
  if (g.status === "completed" || progress >= 100) return "completed";
  if (g.status === "paused") return "paused";
  if (g.status === "cancelled") return "cancelled";
  if (g.deadline && g.deadline < now) return "overdue";
  if (g.deadline && diffDays(now, g.deadline) <= 14) return "soon";
  return "active";
}

/** نسبت پیشرفت واقعی به پیشرفت زمانی مورد انتظار (برای امتیاز زندگی) */
export function expectedProgress(g: Goal, at: string): number | null {
  if (!g.startDate || !g.deadline || g.deadline <= g.startDate) return null;
  return clamp(diffDays(g.startDate, at) / diffDays(g.startDate, g.deadline), 0, 1) * 100;
}
