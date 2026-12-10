"use client";
import { store } from "@/core/db/store";
import type { Rec, Subtask, Task } from "@/core/db/types";
import { timeToMin, today } from "@/core/lib/jalali";
import { uid } from "@/core/lib/utils";
import { DataForm, type Field } from "@/core/ui/form";
import { Modal } from "@/core/ui/kit";
import { toast } from "@/core/ui/toast";

export const PRI_OPTS = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }, { value: "urgent", label: "فوری" }];
export const STATUS_OPTS = [{ value: "todo", label: "انجام نشده" }, { value: "doing", label: "در حال انجام" }, { value: "done", label: "انجام شده" }, { value: "archived", label: "آرشیو" }];
const REC_OPTS = [{ value: "none", label: "بدون تکرار" }, { value: "daily", label: "روزانه" }, { value: "weekly", label: "هفتگی" }, { value: "monthly", label: "ماهانه" }];

const toText = (s: Subtask[] = []) => s.map((x) => `${x.done ? "[x] " : ""}${x.title}`).join("\n");
const fromText = (t: string, old: Subtask[] = []): Subtask[] =>
  t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const done = /^\[x\]\s*/i.test(l);
    const title = l.replace(/^\[x\]\s*/i, "");
    const prev = old.find((o) => o.title === title);
    return { id: prev?.id ?? uid(), title, done };
  });

const fields: Field[] = [
  { key: "title", label: "عنوان", type: "text", required: true },
  { key: "description", label: "توضیحات", type: "textarea" },
  { key: "startDate", label: "تاریخ شروع", type: "date" },
  { key: "due", label: "مهلت", type: "date" },
  { key: "priority", label: "اولویت", type: "select", required: true, options: PRI_OPTS },
  { key: "status", label: "وضعیت", type: "select", required: true, options: STATUS_OPTS },
  { key: "category", label: "دسته‌بندی", type: "text" },
  { key: "project", label: "پروژه", type: "text" },
  { key: "goalId", label: "هدف مرتبط", type: "ref", ref: { col: "goals", label: (r: { title: string }) => r.title } },
  { key: "skillId", label: "مهارت (یادگیری) مرتبط", type: "ref", ref: { col: "skills", label: (r: { title: string }) => r.title } },
  { key: "subtasksText", label: "زیر‌وظایف (هر خط یکی؛ شروع با [x] یعنی انجام‌شده)", type: "textarea" },
  { key: "estimateMin", label: "زمان موردنیاز (دقیقه)", type: "number", min: 0 },
  { key: "spentMin", label: "زمان صرف‌شده (دقیقه)", type: "number", min: 0 },
  { key: "recurrence", label: "تکرار", type: "select", required: true, options: REC_OPTS },
  { key: "blockDate", label: "بلوک زمانی: تاریخ", type: "date" },
  { key: "blockStart", label: "از ساعت", type: "time", showIf: (v) => !!v.blockDate },
  { key: "blockEnd", label: "تا ساعت", type: "time", showIf: (v) => !!v.blockDate },
  { key: "note", label: "یادداشت", type: "textarea" },
];

export function TaskEditor({ task, defaults, onClose }: { task?: Rec<Task> | null; defaults?: Partial<Task>; onClose: () => void }) {
  const initial = task ? { ...task, subtasksText: toText(task.subtasks) } : { priority: "medium", status: "todo", recurrence: "none", due: today(), ...defaults };
  return (
    <Modal open onClose={onClose} title={task ? "ویرایش وظیفه" : "وظیفهٔ جدید"} wide>
      <DataForm
        fields={fields}
        initial={initial}
        onCancel={onClose}
        validate={(v) => (v.blockStart && v.blockEnd && timeToMin(v.blockEnd as string) <= timeToMin(v.blockStart as string) ? { blockEnd: "ساعت پایان باید بعد از شروع باشد" } : undefined)}
        onSubmit={async (v) => {
          const { subtasksText, ...rest } = v;
          const data = { ...rest, subtasks: fromText((subtasksText as string) ?? "", task?.subtasks) } as unknown as Task;
          if (data.status === "done" && !task?.completedAt) data.completedAt = new Date().toISOString();
          if (data.status !== "done") data.completedAt = undefined;
          if (task) await store.update("tasks", task.id, data);
          else await store.create("tasks", data);
          toast.success("ذخیره شد");
          onClose();
        }}
      />
    </Modal>
  );
}
