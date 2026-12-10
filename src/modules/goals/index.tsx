"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus } from "lucide-react";
import { useData } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Goal, GoalCategory, Rec } from "@/core/db/types";
import { fa, fmtPct } from "@/core/lib/fa";
import { addJMonths, diffDays, endOfJMonth, formatJ, startOfJMonth, today } from "@/core/lib/jalali";
import { avg, cn } from "@/core/lib/utils";
import { SeriesChart } from "@/core/ui/charts";
import { CrudView } from "@/core/ui/crud";
import { DataForm } from "@/core/ui/form";
import { Badge, Button, Card, Empty, Modal, Progress, Segmented, Stat } from "@/core/ui/kit";
import { toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { setTaskDone } from "../tasks/logic";
import { goalProgress, goalState } from "./logic";

const CATS: { value: GoalCategory; label: string }[] = [{ value: "finance", label: "مالی" }, { value: "health", label: "سلامت" }, { value: "career", label: "شغلی" }, { value: "learning", label: "یادگیری" }, { value: "personal", label: "شخصی" }, { value: "relations", label: "روابط" }, { value: "lifestyle", label: "سبک زندگی" }, { value: "other", label: "سایر" }];
const PRI = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }];
const STATUS = [{ value: "active", label: "فعال" }, { value: "completed", label: "تکمیل‌شده" }, { value: "paused", label: "متوقف" }, { value: "cancelled", label: "لغوشده" }];
const MODES = [{ value: "manual", label: "دستی" }, { value: "milestones", label: "خودکار: از مراحل" }, { value: "tasks", label: "خودکار: از وظایف مرتبط" }, { value: "finGoal", label: "خودکار: هدف مالی (پس‌انداز)" }, { value: "weight", label: "خودکار: تغییر وزن" }, { value: "skill", label: "خودکار: تکمیل موضوعات مهارت" }, { value: "habit", label: "خودکار: استمرار عادت" }];
const STATE_UI = { completed: ["good", "تکمیل‌شده"], overdue: ["bad", "عقب‌افتاده"], soon: ["warn", "نزدیک به مهلت"], active: ["brand", "فعال"], paused: ["neutral", "متوقف"], cancelled: ["neutral", "لغوشده"] } as const;
const catLabel = (v: string) => CATS.find((c) => c.value === v)?.label ?? v;

function GoalDetail({ goal, onClose }: { goal: Rec<Goal>; onClose: () => void }) {
  const data = useData();
  const g = data.goals.find((x) => x.id === goal.id) ?? goal;
  const [tab, setTab] = useState<"overview" | "milestones" | "tasks" | "journal">("overview");
  const [addTask, setAddTask] = useState(false);
  const p = goalProgress(g, data);
  const ms = data.milestones.filter((m) => m.goalId === g.id).sort((a, b) => a.order - b.order);
  const tasks = data.tasks.filter((t) => t.goalId === g.id && t.status !== "archived");
  const swap = async (m: (typeof ms)[number], dir: -1 | 1) => {
    const i = ms.findIndex((x) => x.id === m.id);
    const o = ms[i + dir];
    if (!o) return;
    await store.update("milestones", m.id, { order: o.order });
    await store.update("milestones", o.id, { order: m.order });
  };
  return (
    <div className="flex flex-col gap-4">
      {g.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={g.image} alt="" className="h-40 w-full rounded-2xl object-cover" />}
      <div className="flex items-center gap-3"><Progress value={p} color="#e056c1" height={10} /><b>{fmtPct(p)}</b></div>
      <Segmented value={tab} onChange={setTab} options={[{ value: "overview", label: "نمای کلی" }, { value: "milestones", label: `مراحل (${fa(ms.length)})` }, { value: "tasks", label: `وظایف (${fa(tasks.length)})` }, { value: "journal", label: "ژورنال" }]} />
      {tab === "overview" && (
        <div className="flex flex-col gap-2 text-sm leading-7">
          <p>{g.description || "بدون توضیحات"}</p>
          <p><b>معیار موفقیت: </b>{g.successCriteria || "—"}</p>
          <p><b>دسته: </b>{catLabel(g.category)} • <b>مهلت: </b>{formatJ(g.deadline)} • <b>روش پیشرفت: </b>{MODES.find((m) => m.value === g.progressMode)?.label}</p>
          {g.progressMode !== "manual" && <p className="rounded-xl bg-brand-soft p-3 text-xs text-brand">پیشرفت این هدف خودکار از داده‌های سایر بخش‌ها محاسبه می‌شود و نیازی به ثبت تکراری نیست.</p>}
        </div>
      )}
      {tab === "milestones" && (
        <CrudView col="milestones" noun="مرحله" addLabel="مرحله جدید" fixed={{ goalId: g.id }} filter={(r) => r.goalId === g.id} sort={(a, b) => a.order - b.order} defaults={() => ({ priority: "medium", status: "todo", progress: 0 })}
          fields={[
            { key: "title", label: "عنوان", type: "text", required: true }, { key: "description", label: "توضیحات", type: "textarea" },
            { key: "startDate", label: "تاریخ شروع", type: "date" }, { key: "endDate", label: "تاریخ پایان", type: "date" },
            { key: "priority", label: "اولویت", type: "select", required: true, options: PRI },
            { key: "status", label: "وضعیت", type: "select", required: true, options: [{ value: "todo", label: "انجام‌نشده" }, { value: "doing", label: "در حال انجام" }, { value: "done", label: "انجام‌شده" }] },
            { key: "progress", label: "درصد پیشرفت", type: "number", min: 0, max: 100, showIf: (v) => v.status === "doing" },
            { key: "note", label: "یادداشت", type: "textarea" },
          ]}
          beforeSave={(v, ex) => ({ ...v, order: ex?.order ?? (ms.length ? Math.max(...ms.map((m) => m.order)) + 1 : 1), progress: v.status === "done" ? 100 : v.status === "todo" ? 0 : v.progress ?? 0 })}
          cascade={[]}
          columns={[
            { header: "مرحله", primary: true, render: (r) => <b>{r.title}</b> },
            { header: "وضعیت", render: (r) => <Badge tone={r.status === "done" ? "good" : r.status === "doing" ? "info" : "neutral"}>{r.status === "done" ? "انجام‌شده" : r.status === "doing" ? "در حال انجام" : "انجام‌نشده"}</Badge> },
            { header: "پایان", render: (r) => formatJ(r.endDate) },
            { header: "پیشرفت", render: (r) => fmtPct(r.progress) },
            { header: "وظایف", render: (r) => { const t = tasks.filter((x) => x.milestoneId === r.id); return t.length ? `${fa(t.filter((x) => x.status === "done").length)}/${fa(t.length)}` : "—"; } },
          ]}
          rowActions={(r) => (<><button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={() => swap(r, -1)} aria-label="بالا"><ArrowUp className="size-4" /></button><button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={() => swap(r, 1)} aria-label="پایین"><ArrowDown className="size-4" /></button></>)}
        />
      )}
      {tab === "tasks" && (
        <div className="flex flex-col gap-3">
          <div className="flex justify-between"><span className="text-sm text-muted">این وظایف در «وظایف» مرکزی نیز دیده می‌شوند.</span><Button size="sm" onClick={() => setAddTask(true)}><Plus className="size-4" />وظیفه</Button></div>
          {tasks.length === 0 ? <Empty title="وظیفه‌ای برای این هدف نیست" /> : (
            <ul className="divide-y divide-line">{tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5"><button onClick={() => setTaskDone(t, t.status !== "done")} className={cn("grid size-6 place-items-center rounded-lg border-2", t.status === "done" ? "border-brand bg-brand text-white" : "border-line")}>{t.status === "done" && <Check className="size-4" />}</button><span className={cn("flex-1", t.status === "done" && "text-muted line-through")}>{t.title}</span>{t.milestoneId && <Badge>{ms.find((m) => m.id === t.milestoneId)?.title}</Badge>}{t.due && <span className="text-xs text-muted">{formatJ(t.due, "dayMonth")}</span>}</li>))}</ul>
          )}
          <Modal open={addTask} onClose={() => setAddTask(false)} title="وظیفهٔ مرتبط با هدف">
            <DataForm compact fields={[{ key: "title", label: "عنوان", type: "text", required: true }, { key: "due", label: "مهلت", type: "date" }, { key: "milestoneId", label: "مرحله (اختیاری)", type: "select", options: ms.map((m) => ({ value: m.id, label: m.title })) }]} onCancel={() => setAddTask(false)}
              onSubmit={async (v) => { await store.create("tasks", { title: v.title as string, due: v.due as string | undefined, priority: "medium", status: "todo", subtasks: [], recurrence: "none", goalId: g.id, milestoneId: v.milestoneId as string | undefined }); setAddTask(false); toast.success("وظیفه ساخته شد"); }} />
          </Modal>
        </div>
      )}
      {tab === "journal" && (
        <CrudView col="goalJournal" noun="یادداشت" addLabel="یادداشت جدید" fixed={{ goalId: g.id }} filter={(r) => r.goalId === g.id} sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
          fields={[{ key: "date", label: "تاریخ", type: "date", required: true }, { key: "text", label: "یادداشت مسیر", type: "textarea", required: true }]}
          columns={[{ header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "یادداشت", primary: true, render: (r) => <span className="whitespace-pre-wrap">{r.text}</span> }]} />
      )}
      <div className="flex justify-end"><Button variant="ghost" onClick={onClose}>بستن</Button></div>
    </div>
  );
}

function GoalsList() {
  const data = useData();
  const [open, setOpen] = useState<Rec<Goal> | null>(null);
  return (
    <>
      <CrudView col="goals" noun="هدف" addLabel="هدف جدید" searchText={(r) => `${r.title} ${r.description ?? ""}`} onRowClick={setOpen} cascade={[["milestones", "goalId"], ["goalJournal", "goalId"]]}
        filters={[{ key: "cat", label: "دسته", options: CATS, match: (r, v) => r.category === v }, { key: "st", label: "وضعیت", options: STATUS, match: (r, v) => r.status === v }]}
        sort={(a, b) => (a.deadline ?? "9") < (b.deadline ?? "9") ? -1 : 1}
        defaults={() => ({ category: "personal", priority: "medium", status: "active", progressMode: "manual", manualProgress: 0, startDate: today() })}
        fields={[
          { key: "title", label: "عنوان", type: "text", required: true },
          { key: "description", label: "توضیحات", type: "textarea" },
          { key: "category", label: "دسته‌بندی", type: "select", required: true, options: CATS },
          { key: "priority", label: "اولویت", type: "select", required: true, options: PRI },
          { key: "startDate", label: "تاریخ شروع", type: "date" }, { key: "deadline", label: "مهلت", type: "date" },
          { key: "status", label: "وضعیت", type: "select", required: true, options: STATUS },
          { key: "successCriteria", label: "معیار موفقیت قابل اندازه‌گیری", type: "text", placeholder: "مثلاً: وزن ۷۵ کیلوگرم" },
          { key: "image", label: "تصویر", type: "image" },
          { key: "progressMode", label: "روش محاسبه پیشرفت", type: "select", required: true, options: MODES },
          { key: "manualProgress", label: "پیشرفت (٪)", type: "number", min: 0, max: 100, showIf: (v) => v.progressMode === "manual" },
          { key: "linkId", label: "هدف مالی مرتبط", type: "ref", ref: { col: "finGoals", label: (r: { title: string }) => r.title }, showIf: (v) => v.progressMode === "finGoal" },
          { key: "linkId", label: "مهارت مرتبط", type: "ref", ref: { col: "skills", label: (r: { title: string }) => r.title }, showIf: (v) => v.progressMode === "skill" },
          { key: "linkId", label: "عادت مرتبط", type: "ref", ref: { col: "habits", label: (r: { name: string }) => r.name }, showIf: (v) => v.progressMode === "habit" },
          { key: "targetValue", label: "هدف استمرار (روز)", type: "number", min: 1, showIf: (v) => v.progressMode === "habit" },
          { key: "weightStart", label: "وزن شروع (kg)", type: "number", showIf: (v) => v.progressMode === "weight", help: "خالی = اولین وزن ثبت‌شده" },
          { key: "weightTarget", label: "وزن هدف (kg)", type: "number", required: false, showIf: (v) => v.progressMode === "weight" },
        ]}
        beforeSave={(v, ex) => ({ ...v, completedAt: v.status === "completed" ? ex?.completedAt ?? today() : undefined })}
        columns={[
          { header: "هدف", primary: true, render: (r) => <span className="flex items-center gap-2">{r.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.image} alt="" className="size-9 rounded-lg object-cover" />}<b>{r.title}</b></span> },
          { header: "دسته", render: (r) => catLabel(r.category) },
          { header: "اولویت", render: (r) => PRI.find((p) => p.value === r.priority)?.label },
          { header: "مهلت", render: (r) => formatJ(r.deadline) },
          { header: "وضعیت", render: (r) => { const [t, l] = STATE_UI[goalState(r, goalProgress(r, data))]; return <Badge tone={t}>{l}</Badge>; } },
          { header: "پیشرفت", className: "min-w-36", render: (r) => { const p = goalProgress(r, data); return <div className="flex items-center gap-2"><Progress value={p} color="#e056c1" /><span className="text-xs">{fmtPct(p)}</span></div>; } },
        ]}
      />
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title} wide>{open && <GoalDetail goal={open} onClose={() => setOpen(null)} />}</Modal>
    </>
  );
}

function GoalsDashboard() {
  const data = useData();
  const rows = data.goals.map((g) => ({ g, p: goalProgress(g, data) }));
  const st = rows.map((r) => ({ ...r, s: goalState(r.g, r.p) }));
  const active = st.filter((x) => x.s === "active" || x.s === "soon" || x.s === "overdue");
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="اهداف فعال" value={fa(active.length)} color="#e056c1" />
        <Stat label="تکمیل‌شده" value={fa(st.filter((x) => x.s === "completed").length)} color="#14b57e" />
        <Stat label="عقب‌افتاده" value={fa(st.filter((x) => x.s === "overdue").length)} color="#ef4468" />
        <Stat label="نزدیک به مهلت" value={fa(st.filter((x) => x.s === "soon").length)} color="#f5a524" />
        <Stat label="پیشرفت کلی" value={fmtPct(avg(active.map((x) => x.p)))} />
      </div>
      <Card title="اهداف مهم"><ul className="flex flex-col gap-3">{active.filter((x) => x.g.priority === "high").map(({ g, p }) => <li key={g.id}><div className="mb-1 flex justify-between text-sm"><b>{g.title}</b><span className="text-muted">{fmtPct(p)}</span></div><Progress value={p} color="#e056c1" /></li>)}{active.filter((x) => x.g.priority === "high").length === 0 && <Empty title="هدف مهمی ثبت نشده" text="اولویت یک هدف را «زیاد» کنید." />}</ul></Card>
      <DashboardGrid scope="goals" builtins={SCOPE_BUILTINS.goals} defaultRange="last30" />
    </div>
  );
}

function Timeline() {
  const data = useData();
  const goals = data.goals.filter((g) => g.startDate && g.deadline && g.status !== "cancelled");
  const min = goals.length ? goals.map((g) => g.startDate!).sort()[0] : today();
  const max = goals.length ? goals.map((g) => g.deadline!).sort().reverse()[0] : today();
  const span = Math.max(1, diffDays(min, max));
  const items = [
    ...data.goals.filter((g) => g.deadline).map((g) => ({ id: g.id, date: g.deadline!, title: g.title, kind: "هدف", done: g.status === "completed" })),
    ...data.milestones.filter((m) => m.endDate).map((m) => ({ id: m.id, date: m.endDate!, title: `${data.goals.find((g) => g.id === m.goalId)?.title ?? ""} ← ${m.title}`, kind: "مرحله", done: m.status === "done" })),
  ].sort((a, b) => (a.date < b.date ? -1 : 1));
  const byMonth = useMemo(() => { const m = new Map<string, typeof items>(); for (const i of items) { const k = startOfJMonth(i.date); (m.get(k) ?? m.set(k, []).get(k)!).push(i); } return Array.from(m); }, [data.goals, data.milestones]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-4">
      <Card title="نمودار زمانی اهداف (گانت)">
        {goals.length === 0 ? <Empty title="هدفی با تاریخ شروع و مهلت وجود ندارد" /> : (
          <div className="flex flex-col gap-3">
            <div className="flex justify-between text-xs text-muted"><span>{formatJ(min, "monthYear")}</span><span>{formatJ(max, "monthYear")}</span></div>
            {goals.map((g) => { const p = goalProgress(g, data); const l = (diffDays(min, g.startDate!) / span) * 100; const w = Math.max(3, (diffDays(g.startDate!, g.deadline!) / span) * 100); return (
              <div key={g.id}><div className="mb-1 text-sm">{g.title}</div><div className="relative h-5 rounded-full bg-surface-2"><div className="absolute top-0 h-5 overflow-hidden rounded-full bg-[#e056c1]/25" style={{ right: `${l}%`, width: `${w}%` }}><div className="h-full bg-[#e056c1]" style={{ width: `${p}%`, marginRight: 0 }} /></div>{today() >= min && today() <= max && <div className="absolute -top-1 h-7 w-0.5 bg-brand" style={{ right: `${(diffDays(min, today()) / span) * 100}%` }} />}</div></div>); })}
          </div>
        )}
      </Card>
      <Card title="خط زمانی مهلت‌ها">
        {byMonth.length === 0 ? <Empty title="موردی نیست" /> : byMonth.map(([m, list]) => (
          <div key={m} className="mb-4"><div className="mb-2 text-sm font-bold text-brand">{formatJ(m, "monthYear")}</div><ul className="relative mr-2 flex flex-col gap-2 border-r-2 border-line pr-4">{list.map((i) => <li key={i.id} className="relative text-sm"><span className={cn("absolute -right-[1.35rem] top-2 size-2.5 rounded-full", i.done ? "bg-good" : "bg-brand")} />{formatJ(i.date, "dayMonth")} — <Badge>{i.kind}</Badge> <span className={i.done ? "text-muted line-through" : ""}>{i.title}</span></li>)}</ul></div>
        ))}
      </Card>
    </div>
  );
}

function GoalAnalytics() {
  const data = useData();
  const active = data.goals.filter((g) => g.status === "active");
  const months = Array.from({ length: 6 }, (_, i) => { const m = addJMonths(today(), -(5 - i)); const f = startOfJMonth(m), t = endOfJMonth(m); return { label: formatJ(m, "monthYear"), value: data.goals.filter((g) => g.status === "completed" && g.completedAt && g.completedAt >= f && g.completedAt <= t).length }; });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="پیشرفت اهداف فعال"><SeriesChart kind="bar" data={active.map((g) => ({ label: g.title, value: Math.round(goalProgress(g, data)) }))} series={[{ key: "value", name: "پیشرفت ٪", color: "#e056c1" }]} fmt={(n) => fmtPct(n)} /></Card>
      <Card title="اهداف تکمیل‌شده در هر ماه (مقایسه دوره‌ها)"><SeriesChart kind="bar" data={months} series={[{ key: "value", name: "تعداد", color: "#14b57e" }]} /></Card>
      <Card title="تحلیل عملکرد" className="lg:col-span-2">
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-2xl bg-surface-2 p-3">میانگین پیشرفت اهداف فعال<div className="text-xl font-bold">{fmtPct(avg(active.map((g) => goalProgress(g, data))))}</div></div>
          <div className="rounded-2xl bg-surface-2 p-3">نرخ تکمیل کل<div className="text-xl font-bold">{data.goals.length ? fmtPct((data.goals.filter((g) => g.status === "completed").length / data.goals.length) * 100) : "—"}</div></div>
          <div className="rounded-2xl bg-surface-2 p-3">هدف‌های عقب‌افتاده<div className="text-xl font-bold text-bad">{fa(active.filter((g) => g.deadline && g.deadline < today()).length)}</div></div>
        </div>
      </Card>
    </div>
  );
}

export default function GoalsModule({ sub }: { sub?: string }) {
  const tab = useTab("goals", sub);
  return (
    <ModuleFrame mod="goals" sub={sub}>
      {tab === "dashboard" && <GoalsDashboard />}
      {tab === "list" && <GoalsList />}
      {tab === "timeline" && <Timeline />}
      {tab === "analytics" && <GoalAnalytics />}
    </ModuleFrame>
  );
}
