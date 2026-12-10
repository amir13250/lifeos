"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowDownCircle, ArrowUpCircle, BookOpen, CheckSquare, Droplet, Flame, NotebookPen, Plus, Settings2, Target, type LucideIcon } from "lucide-react";
import { useCol, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { GlucoseKind } from "@/core/db/types";
import { today, nowTime } from "@/core/lib/jalali";
import { Button, Modal } from "@/core/ui/kit";
import { DataForm, type Field } from "@/core/ui/form";
import { toast } from "@/core/ui/toast";
import { logId, isDoneValue } from "@/modules/habits/logic";

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const GLUCOSE_OPTS = [["fasting", "ناشتا"], ["before_meal", "قبل از غذا"], ["after_meal", "بعد از غذا"], ["night", "شب"], ["random", "تصادفی"], ["after_exercise", "بعد از ورزش"], ["special", "موارد خاص"]].map(([value, label]) => ({ value, label }));
const PRI = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }];

interface QA { key: string; title: string; icon: LucideIcon; color: string; fields: Field[]; init?: () => Record<string, unknown>; save: (v: Record<string, unknown>) => Promise<void>; needs?: { col: "accounts"; msg: string; href: string } }

function txAction(type: "income" | "expense"): QA {
  return {
    key: type, title: type === "income" ? "ثبت درآمد" : "ثبت هزینه", icon: type === "income" ? ArrowUpCircle : ArrowDownCircle, color: type === "income" ? "#14b57e" : "#ef4468",
    needs: { col: "accounts", msg: "ابتدا یک حساب مالی بسازید.", href: "/finance/accounts" },
    fields: [
      { key: "amount", label: "مبلغ", type: "number", required: true, min: 0 },
      { key: "accountId", label: "حساب", type: "ref", required: true, ref: { col: "accounts", label: (r: { name: string; currency: string }) => `${r.name} (${r.currency})` } },
      { key: "categoryId", label: "دسته‌بندی", type: "ref", ref: { col: "categories", label: (r: { name: string }) => r.name, filter: (r: { kind: string }) => r.kind === type } },
      { key: "date", label: "تاریخ", type: "date", required: true },
      { key: "note", label: "توضیحات", type: "text" },
    ],
    init: () => ({ date: today(), accountId: store.col("accounts")[0]?.id }),
    async save(v) {
      const acc = store.get("accounts", v.accountId as string);
      await store.create("transactions", { type, amount: v.amount as number, currency: acc?.currency ?? "IRT", accountId: v.accountId as string, categoryId: v.categoryId as string | undefined, date: v.date as string, note: v.note as string | undefined });
    },
  };
}

const ACTIONS: QA[] = [
  txAction("expense"),
  txAction("income"),
  {
    key: "glucose", title: "ثبت قند خون", icon: Droplet, color: "#ef4468",
    fields: [
      { key: "value", label: "مقدار (mg/dL)", type: "number", required: true, min: 10, max: 900 },
      { key: "kind", label: "نوع اندازه‌گیری", type: "select", required: true, options: GLUCOSE_OPTS },
      { key: "date", label: "تاریخ", type: "date", required: true },
      { key: "time", label: "ساعت", type: "time", required: true },
      { key: "note", label: "توضیحات", type: "text" },
    ],
    init: () => ({ date: today(), time: nowTime(), kind: "random" }),
    save: async (v) => { await store.create("glucose", { value: v.value as number, kind: v.kind as GlucoseKind, date: v.date as string, time: v.time as string, note: v.note as string | undefined, tags: [] }); },
  },
  {
    key: "task", title: "وظیفهٔ جدید", icon: CheckSquare, color: "#2f9bff",
    fields: [
      { key: "title", label: "عنوان", type: "text", required: true },
      { key: "due", label: "مهلت", type: "date" },
      { key: "priority", label: "اولویت", type: "select", required: true, options: [...PRI, { value: "urgent", label: "فوری" }] },
    ],
    init: () => ({ priority: "medium", due: today() }),
    save: async (v) => { await store.create("tasks", { title: v.title as string, due: v.due as string | undefined, priority: v.priority as "low", status: "todo", subtasks: [], recurrence: "none" }); },
  },
  {
    key: "goal", title: "هدف جدید", icon: Target, color: "#e056c1",
    fields: [
      { key: "title", label: "عنوان", type: "text", required: true },
      { key: "category", label: "دسته‌بندی", type: "select", required: true, options: [["finance", "مالی"], ["health", "سلامت"], ["career", "شغلی"], ["learning", "یادگیری"], ["personal", "شخصی"], ["relations", "روابط"], ["lifestyle", "سبک زندگی"], ["other", "سایر"]].map(([value, label]) => ({ value, label })) },
      { key: "deadline", label: "مهلت", type: "date" },
      { key: "priority", label: "اولویت", type: "select", required: true, options: PRI },
    ],
    init: () => ({ category: "personal", priority: "medium" }),
    save: async (v) => { await store.create("goals", { title: v.title as string, category: v.category as "other", deadline: v.deadline as string | undefined, startDate: today(), priority: v.priority as "low", status: "active", progressMode: "manual", manualProgress: 0 }); },
  },
  {
    key: "habit", title: "ثبت عادت", icon: Flame, color: "#f5a524",
    fields: [
      { key: "habitId", label: "عادت", type: "ref", required: true, ref: { col: "habits", label: (r: { icon: string; name: string }) => `${r.icon} ${r.name}`, filter: (r: { active: boolean }) => r.active } },
      { key: "value", label: "مقدار (برای عادت‌های غیر بله/خیر)", type: "number", min: 0 },
      { key: "note", label: "یادداشت", type: "text" },
    ],
    save: async (v) => {
      const h = store.get("habits", v.habitId as string);
      if (!h) throw new Error("عادت پیدا نشد");
      const value = h.type === "boolean" ? 1 : ((v.value as number) ?? 0);
      await store.upsert("habitLogs", logId(h.id, today()), { habitId: h.id, date: today(), kind: "log", value, done: isDoneValue(h, value), note: v.note as string | undefined });
    },
  },
  {
    key: "note", title: "یادداشت جدید", icon: NotebookPen, color: "#8b5cf6",
    fields: [
      { key: "title", label: "عنوان", type: "text", required: true },
      { key: "text", label: "متن", type: "textarea" },
      { key: "tags", label: "برچسب‌ها", type: "tags" },
    ],
    save: async (v) => { await store.create("notes", { title: v.title as string, html: `<p>${esc((v.text as string) ?? "").replace(/\n/g, "<br>")}</p>`, tags: (v.tags as string[]) ?? [], kind: "note" }); },
  },
  {
    key: "study", title: "ثبت زمان مطالعه", icon: BookOpen, color: "#0ea5a4",
    fields: [
      { key: "skillId", label: "مهارت", type: "ref", required: true, ref: { col: "skills", label: (r: { title: string }) => r.title } },
      { key: "minutes", label: "مدت (دقیقه)", type: "number", required: true, min: 1 },
      { key: "date", label: "تاریخ", type: "date", required: true },
      { key: "note", label: "توضیحات", type: "text" },
    ],
    init: () => ({ date: today() }),
    save: async (v) => { await store.create("studyLogs", { skillId: v.skillId as string, minutes: v.minutes as number, date: v.date as string, note: v.note as string | undefined }); },
  },
];

export function QuickActions() {
  const [prefs, setPrefs] = usePrefs();
  const accounts = useCol("accounts");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const [active, setActive] = useState<QA | null>(null);
  const shown = ACTIONS.filter((a) => prefs.quickActions.includes(a.key));
  const toggle = (k: string) => setPrefs({ quickActions: prefs.quickActions.includes(k) ? prefs.quickActions.filter((x) => x !== k) : [...prefs.quickActions, k] });
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="عملیات سریع" className="no-print fixed bottom-20 left-4 z-40 grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-xl shadow-brand/40 transition active:scale-95 md:bottom-6 md:left-6">
        <Plus className="size-7" />
      </button>
      <Modal open={open && !active} onClose={() => { setOpen(false); setEdit(false); }} title="عملیات سریع"
        footer={<Button variant="ghost" size="sm" onClick={() => setEdit(!edit)}><Settings2 className="size-4" />{edit ? "پایان شخصی‌سازی" : "شخصی‌سازی میانبرها"}</Button>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(edit ? ACTIONS : shown).map((a) => {
            const on = prefs.quickActions.includes(a.key);
            return (
              <button key={a.key} onClick={() => (edit ? toggle(a.key) : setActive(a))} className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-sm font-medium transition active:scale-95 ${edit && !on ? "border-dashed border-line opacity-50" : "border-line hover:bg-surface-2"}`}>
                <span className="grid size-11 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${a.color} 15%, transparent)`, color: a.color }}><a.icon className="size-5" /></span>
                {a.title}
                {edit && <span className="text-xs text-muted">{on ? "فعال ✓" : "غیرفعال"}</span>}
              </button>
            );
          })}
          {!edit && shown.length === 0 && <p className="col-span-full text-center text-sm text-muted">هیچ میانبری فعال نیست؛ «شخصی‌سازی میانبرها» را بزنید.</p>}
        </div>
      </Modal>
      <Modal open={!!active} onClose={() => setActive(null)} title={active?.title}>
        {active && active.needs && accounts.length === 0 ? (
          <div className="text-center"><p className="mb-4 text-sm">{active.needs.msg}</p><Link href={active.needs.href} onClick={() => { setActive(null); setOpen(false); }} className="inline-flex rounded-xl bg-brand px-4 py-2 text-sm text-white">رفتن به صفحه حساب‌ها</Link></div>
        ) : active ? (
          <DataForm compact fields={active.fields} initial={active.init?.()} onCancel={() => setActive(null)} onSubmit={async (v) => { await active.save(v); toast.success("ذخیره شد"); setActive(null); setOpen(false); }} />
        ) : null}
      </Modal>
    </>
  );
}
