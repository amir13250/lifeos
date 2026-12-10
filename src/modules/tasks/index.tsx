"use client";
import { useMemo, useState } from "react";
import { Archive, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { useData, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Rec, Task } from "@/core/db/types";
import { buildFeed, itemsOnDay } from "@/core/calendarFeed";
import { fa, fmtPct, normalizeSearch } from "@/core/lib/fa";
import { addDays, addJMonths, endOfJMonth, formatJ, startOfJMonth, startOfWeek, timeToMin, today } from "@/core/lib/jalali";
import { sum, cn } from "@/core/lib/utils";
import { CalendarBoard } from "@/core/ui/calboard";
import { SeriesChart } from "@/core/ui/charts";
import { Badge, Button, Card, Empty, Segmented, Stat } from "@/core/ui/kit";
import { confirmDialog, toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { TaskEditor, PRI_OPTS } from "./editor";
import { PRIORITY_LABEL, PRIORITY_TONE, STATUS_LABEL, setTaskDone } from "./logic";

type Ed = { task?: Rec<Task>; defaults?: Partial<Task> } | null;

function TaskRow({ t, onEdit }: { t: Rec<Task>; onEdit: () => void }) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const done = t.status === "done";
  const sd = t.subtasks.filter((s) => s.done).length;
  const overdue = !!t.due && t.due < today() && !done;
  const toggleSub = (id: string) => store.update("tasks", t.id, { subtasks: t.subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s)) });
  return (
    <li className="card p-3.5">
      <div className="flex items-start gap-3">
        <button onClick={() => setTaskDone(t, !done)} aria-label="تکمیل" className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-xl border-2 transition active:scale-90", done ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>{done && <Check className="size-4" />}</button>
        <div className="min-w-0 flex-1">
          <div className={cn("font-medium", done && "text-muted line-through")}>{t.title}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
            {t.status === "doing" && <Badge tone="info">در حال انجام</Badge>}
            {t.due && <Badge tone={overdue ? "bad" : "neutral"}>مهلت {formatJ(t.due, "dayMonth")}</Badge>}
            {t.blockDate && <Badge tone="info"><Clock className="size-3" />{formatJ(t.blockDate, "dayMonth")} {t.blockStart && fa(t.blockStart)}</Badge>}
            {t.recurrence !== "none" && <Badge><Repeat className="size-3" />تکرار</Badge>}
            {t.goalId && <Badge tone="brand">🎯 {data.goals.find((g) => g.id === t.goalId)?.title}</Badge>}
            {t.skillId && <Badge tone="brand">📘 {data.skills.find((g) => g.id === t.skillId)?.title}</Badge>}
            {t.category && <Badge>{t.category}</Badge>}
            {t.subtasks.length > 0 && <button onClick={() => setOpen(!open)} className="flex items-center gap-1 text-xs text-muted">{fa(sd)}/{fa(t.subtasks.length)} زیر‌وظیفه <ChevronDown className={cn("size-3 transition", open && "rotate-180")} /></button>}
          </div>
        </div>
        <div className="flex shrink-0">
          <button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={onEdit} aria-label="ویرایش"><Pencil className="size-4" /></button>
          <button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={() => store.update("tasks", t.id, { status: t.status === "archived" ? "todo" : "archived" })} aria-label="آرشیو"><Archive className="size-4" /></button>
          <button className="grid size-9 place-items-center rounded-xl text-bad hover:bg-surface-2" onClick={async () => { if (await confirmDialog("این وظیفه حذف شود؟")) { await store.remove("tasks", t.id); toast.success("حذف شد"); } }} aria-label="حذف"><Trash2 className="size-4" /></button>
        </div>
      </div>
      {open && <ul className="mt-2 mr-10 flex flex-col gap-1">{t.subtasks.map((s) => <li key={s.id}><label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={s.done} onChange={() => toggleSub(s.id)} /><span className={s.done ? "text-muted line-through" : ""}>{s.title}</span></label></li>)}</ul>}
    </li>
  );
}

function ListView({ onEdit }: { onEdit: (t: Rec<Task>) => void }) {
  const data = useData();
  const [q, setQ] = useState("");
  const [st, setSt] = useState<"open" | "done" | "archived" | "all">("open");
  const [pri, setPri] = useState("");
  const [cat, setCat] = useState("");
  const cats = Array.from(new Set(data.tasks.map((t) => t.category).filter(Boolean))) as string[];
  const rank = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
  const list = useMemo(() => {
    const n = normalizeSearch(q);
    return data.tasks.filter((t) => (st === "all" ? t.status !== "archived" : st === "open" ? t.status === "todo" || t.status === "doing" : t.status === st))
      .filter((t) => !pri || t.priority === pri).filter((t) => !cat || t.category === cat)
      .filter((t) => !n || normalizeSearch(`${t.title} ${t.description ?? ""} ${t.project ?? ""} ${t.category ?? ""}`).includes(n))
      .sort((a, b) => (rank[a.priority] - rank[b.priority]) || ((a.due ?? "9") < (b.due ?? "9") ? -1 : 1));
  }, [data.tasks, q, st, pri, cat]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="inp !w-auto min-w-40 flex-1 sm:max-w-60" placeholder="جستجو…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Segmented value={st} onChange={setSt} options={[{ value: "open", label: "باز" }, { value: "done", label: "انجام‌شده" }, { value: "archived", label: "آرشیو" }, { value: "all", label: "همه" }]} />
        <select className="inp !w-auto" value={pri} onChange={(e) => setPri(e.target.value)}><option value="">اولویت: همه</option>{PRI_OPTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
        {cats.length > 0 && <select className="inp !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">دسته: همه</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>}
      </div>
      {list.length === 0 ? <div className="card"><Empty title="وظیفه‌ای پیدا نشد" text="با دکمهٔ «وظیفهٔ جدید» شروع کنید." /></div> : <ul className="flex flex-col gap-2">{list.map((t) => <TaskRow key={t.id} t={t} onEdit={() => onEdit(t)} />)}</ul>}
    </div>
  );
}

function Kanban({ onEdit }: { onEdit: (t: Rec<Task>) => void }) {
  const data = useData();
  const [drag, setDrag] = useState<string | null>(null);
  const cols = [["todo", "انجام نشده", "#64748b"], ["doing", "در حال انجام", "#2f9bff"], ["done", "انجام شده", "#14b57e"]] as const;
  const move = async (id: string, status: Task["status"]) => {
    const t = store.get("tasks", id);
    if (!t || t.status === status) return;
    if (status === "done") await setTaskDone(t, true);
    else await store.update("tasks", id, { status, completedAt: undefined });
  };
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cols.map(([k, l, c]) => {
        const list = data.tasks.filter((t) => t.status === k).sort((a, b) => ((a.due ?? "9") < (b.due ?? "9") ? -1 : 1));
        return (
          <div key={k} onDragOver={(e) => drag && e.preventDefault()} onDrop={() => { if (drag) move(drag, k); setDrag(null); }} className="min-h-40 rounded-2xl bg-surface-2/60 p-2.5">
            <div className="mb-2 flex items-center gap-2 px-1.5 text-sm font-bold"><span className="size-2.5 rounded-full" style={{ background: c }} />{l}<span className="text-xs font-normal text-muted">{fa(list.length)}</span></div>
            <div className="flex flex-col gap-2">
              {list.map((t) => (
                <div key={t.id} draggable onDragStart={() => setDrag(t.id)} onDragEnd={() => setDrag(null)} className="card cursor-grab p-3">
                  <div className="flex items-start justify-between gap-2"><button className="text-right text-sm font-medium" onClick={() => onEdit(t)}>{t.title}</button><Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge></div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">{t.due && <span className={t.due < today() && k !== "done" ? "text-bad" : ""}>{formatJ(t.due, "dayMonth")}</span>}
                    <span className="mr-auto flex gap-1">{cols.filter(([x]) => x !== k).map(([x, xl]) => <button key={x} onClick={() => move(t.id, x)} className="rounded-lg bg-surface-2 px-1.5 py-0.5 hover:text-brand">← {xl}</button>)}</span></div>
                </div>
              ))}
              {list.length === 0 && <p className="py-4 text-center text-xs text-muted">خالی</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskCalendar({ onEdit, onNew }: { onEdit: (t: Rec<Task>) => void; onNew: (d: string) => void }) {
  const data = useData();
  const [prefs] = usePrefs();
  const [cursor, setCursor] = useState(today());
  const items = useMemo(() => buildFeed(data, { from: addDays(startOfJMonth(cursor), -7), to: addDays(endOfJMonth(cursor), 7) }, prefs.baseCurrency).filter((i) => i.kind === "task" || i.kind === "block"), [data, cursor, prefs.baseCurrency]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between"><Button variant="ghost" size="icon" onClick={() => setCursor(addJMonths(cursor, -1))}><ChevronRight className="size-5" /></Button><b>{formatJ(cursor, "monthYear")}</b><Button variant="ghost" size="icon" onClick={() => setCursor(addJMonths(cursor, 1))}><ChevronLeft className="size-5" /></Button></div>
      <CalendarBoard view="month" cursor={cursor} items={items} onCreate={onNew} onOpen={(i) => { const t = i.editable && store.get("tasks", i.editable.id); if (t) onEdit(t); }} />
      <p className="text-xs text-muted">برای تغییر مهلت، وظیفه را روی روز دیگر بکشید و رها کنید.</p>
    </div>
  );
}

function Daily({ onEdit, onNew }: { onEdit: (t: Rec<Task>) => void; onNew: (d: string) => void }) {
  const data = useData();
  const [date, setDate] = useState(today());
  const day = data.tasks.filter((t) => t.status !== "archived" && (t.due === date || t.blockDate === date));
  const blocks = day.filter((t) => t.blockDate === date && t.blockStart).sort((a, b) => timeToMin(a.blockStart!) - timeToMin(b.blockStart!));
  const rest = day.filter((t) => !blocks.includes(t));
  const planned = sum(blocks.map((t) => (t.blockEnd ? timeToMin(t.blockEnd) - timeToMin(t.blockStart!) : t.estimateMin ?? 60)));
  void itemsOnDay;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="icon" onClick={() => setDate(addDays(date, -1))}><ChevronRight className="size-5" /></Button><b className="min-w-44 text-center">{date === today() ? "امروز • " : ""}{formatJ(date, "weekday")}</b><Button variant="outline" size="icon" onClick={() => setDate(addDays(date, 1))}><ChevronLeft className="size-5" /></Button><Button variant="ghost" size="sm" onClick={() => setDate(today())}>امروز</Button><Button className="mr-auto" size="sm" onClick={() => onNew(date)}><Plus className="size-4" />وظیفه</Button></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="برنامهٔ زمان‌بندی‌شده" action={<span className="text-xs text-muted">{fa(Math.round(planned / 60 * 10) / 10)} ساعت برنامه‌ریزی‌شده</span>}>
          {blocks.length === 0 ? <Empty title="بلوک زمانی ندارید" text="در ویرایش وظیفه، «بلوک زمانی» را تنظیم کنید." /> : <ul className="flex flex-col gap-2">{blocks.map((t) => <li key={t.id} className="flex items-center gap-3 rounded-2xl border-r-4 bg-surface-2 p-3" style={{ borderColor: "#2f9bff" }}><span className="w-24 text-xs text-muted">{fa(t.blockStart)} تا {fa(t.blockEnd ?? "؟")}</span><button className={cn("flex-1 text-right", t.status === "done" && "text-muted line-through")} onClick={() => onEdit(t)}>{t.title}</button><button onClick={() => setTaskDone(t, t.status !== "done")} className={cn("grid size-7 place-items-center rounded-lg border-2", t.status === "done" ? "border-brand bg-brand text-white" : "border-line")}>{t.status === "done" && <Check className="size-4" />}</button></li>)}</ul>}
        </Card>
        <Card title="سایر وظایف روز">
          {rest.length === 0 ? <Empty title="وظیفهٔ دیگری نیست" /> : <ul className="flex flex-col gap-1">{rest.map((t) => <TaskRow key={t.id} t={t} onEdit={() => onEdit(t)} />)}</ul>}
        </Card>
      </div>
    </div>
  );
}

function TaskAnalytics() {
  const data = useData();
  const done = data.tasks.filter((t) => t.status === "done");
  const open = data.tasks.filter((t) => t.status === "todo" || t.status === "doing");
  const cnt = (f: string, t: string) => done.filter((x) => x.completedAt && x.completedAt.slice(0, 10) >= f && x.completedAt.slice(0, 10) <= t).length;
  const daily = Array.from({ length: 14 }, (_, i) => { const d = addDays(today(), -(13 - i)); return { label: formatJ(d, "dayMonth"), value: cnt(d, d) }; });
  const weekly = Array.from({ length: 8 }, (_, i) => { const f = addDays(startOfWeek(today()), -7 * (7 - i)); return { label: formatJ(f, "dayMonth"), value: cnt(f, addDays(f, 6)) }; });
  const monthly = Array.from({ length: 6 }, (_, i) => { const m = addJMonths(today(), -(5 - i)); return { label: formatJ(m, "monthYear"), value: cnt(startOfJMonth(m), endOfJMonth(m)) }; });
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="تکمیل‌شده" value={fa(done.length)} color="#14b57e" /><Stat label="باقی‌مانده" value={fa(open.length)} color="#2f9bff" />
        <Stat label="درصد تکمیل" value={fmtPct(done.length + open.length ? (done.length / (done.length + open.length)) * 100 : null)} /><Stat label="زمان صرف‌شده" value={`${fa(Math.round(sum(data.tasks.map((t) => t.spentMin ?? 0)) / 60))} ساعت`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="عملکرد روزانه (۱۴ روز)"><SeriesChart kind="bar" data={daily} series={[{ key: "value", name: "تکمیل", color: "#6d5efc" }]} /></Card>
        <Card title="عملکرد هفتگی"><SeriesChart kind="bar" data={weekly} series={[{ key: "value", name: "تکمیل", color: "#14b57e" }]} /></Card>
        <Card title="عملکرد ماهانه"><SeriesChart kind="bar" data={monthly} series={[{ key: "value", name: "تکمیل", color: "#f5a524" }]} /></Card>
      </div>
      <DashboardGrid scope="tasks" builtins={SCOPE_BUILTINS.tasks} defaultRange="last30" />
    </div>
  );
}

export default function TasksModule({ sub }: { sub?: string }) {
  const tab = useTab("tasks", sub);
  const [ed, setEd] = useState<Ed>(null);
  return (
    <ModuleFrame mod="tasks" sub={sub} actions={<Button onClick={() => setEd({})}><Plus className="size-4" />وظیفهٔ جدید</Button>}>
      {tab === "list" && <ListView onEdit={(t) => setEd({ task: t })} />}
      {tab === "kanban" && <Kanban onEdit={(t) => setEd({ task: t })} />}
      {tab === "calendar" && <TaskCalendar onEdit={(t) => setEd({ task: t })} onNew={(d) => setEd({ defaults: { due: d } })} />}
      {tab === "daily" && <Daily onEdit={(t) => setEd({ task: t })} onNew={(d) => setEd({ defaults: { due: d } })} />}
      {tab === "analytics" && <TaskAnalytics />}
      {ed && <TaskEditor task={ed.task} defaults={ed.defaults} onClose={() => setEd(null)} />}
    </ModuleFrame>
  );
}
