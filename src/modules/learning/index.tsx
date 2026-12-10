"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Check, NotebookPen, Plus, Star, Trash2 } from "lucide-react";
import { useData } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Note, Rec, Skill } from "@/core/db/types";
import { fa, fmtDuration, fmtNum, fmtPct, normalizeSearch } from "@/core/lib/fa";
import { WEEKDAYS, addDays, addJMonths, eachDay, endOfJMonth, formatJ, startOfJMonth, startOfWeek, today } from "@/core/lib/jalali";
import { inRange, previousRange } from "@/core/lib/ranges";
import { stripHtml } from "@/core/lib/sanitize";
import { cn, pctChange, sum } from "@/core/lib/utils";
import { SeriesChart } from "@/core/ui/charts";
import { CrudView } from "@/core/ui/crud";
import { DataForm } from "@/core/ui/form";
import { Badge, Button, Card, DeltaBadge, Empty, Modal, Progress, Segmented, Stat } from "@/core/ui/kit";
import { RangePicker, useRange } from "@/core/ui/range";
import { NoteEditor, NoteView } from "@/core/ui/rich";
import { confirmDialog, toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { skillProgress } from "../goals/logic";

const PRI = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }];
const LEVELS = [{ value: "1", label: "۱ - مبتدی" }, { value: "2", label: "۲ - تازه‌کار" }, { value: "3", label: "۳ - متوسط" }, { value: "4", label: "۴ - پیشرفته" }, { value: "5", label: "۵ - خبره" }];
const SK_STATUS = [{ value: "active", label: "فعال" }, { value: "paused", label: "متوقف" }, { value: "done", label: "تکمیل‌شده" }];
const topicTitle = (d: ReturnType<typeof useData>, id?: string) => d.topics.find((t) => t.id === id)?.title;

async function newNote(extra: Partial<Note> = {}) {
  return store.create("notes", { title: "", html: "", tags: [], kind: "note", ...extra });
}

function SkillDetail({ skill }: { skill: Rec<Skill> }) {
  const data = useData();
  const [tab, setTab] = useState<"topics" | "main" | "notes" | "study">("topics");
  const [noteOf, setNoteOf] = useState<Rec<Note> | null>(null);
  const [topicNotes, setTopicNotes] = useState<string | null>(null);
  const topics = data.topics.filter((t) => t.skillId === skill.id).sort((a, b) => a.order - b.order);
  const main = data.notes.find((n) => n.kind === "main" && n.skillId === skill.id);
  const [mainNote, setMainNote] = useState<Rec<Note> | null>(null);
  const swap = async (t: (typeof topics)[number], dir: -1 | 1) => { const i = topics.findIndex((x) => x.id === t.id); const o = topics[i + dir]; if (!o) return; await store.update("topics", t.id, { order: o.order }); await store.update("topics", o.id, { order: t.order }); };
  const openMain = async () => setMainNote(main ?? (await newNote({ kind: "main", skillId: skill.id, title: `یادداشت اصلی: ${skill.title}` })));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3"><Progress value={skillProgress(skill.id, data)} color="#0ea5a4" height={10} /><b>{fmtPct(skillProgress(skill.id, data))}</b></div>
      <Segmented value={tab} onChange={setTab} options={[{ value: "topics", label: `موضوعات (${fa(topics.length)})` }, { value: "main", label: "یادداشت اصلی" }, { value: "notes", label: "یادداشت‌ها" }, { value: "study", label: "مطالعه" }]} />
      {tab === "topics" && (
        <CrudView col="topics" noun="موضوع" addLabel="موضوع جدید" fixed={{ skillId: skill.id }} filter={(r) => r.skillId === skill.id} sort={(a, b) => a.order - b.order}
          fields={[
            { key: "title", label: "عنوان موضوع/فصل", type: "text", required: true }, { key: "description", label: "توضیحات", type: "textarea" },
            { key: "done", label: "تکمیل شده", type: "bool" }, { key: "startDate", label: "تاریخ شروع", type: "date" },
            { key: "reviewDate", label: "تاریخ مرور بعدی (دستی)", type: "date" },
          ]}
          beforeSave={(v, ex) => ({ ...v, order: ex?.order ?? (topics.length ? Math.max(...topics.map((t) => t.order)) + 1 : 1), doneDate: v.done ? ex?.doneDate ?? today() : undefined, done: !!v.done })}
          columns={[
            { header: "موضوع", primary: true, render: (r) => <span className={cn("font-bold", r.done && "text-muted line-through")}>{r.title}</span> },
            { header: "وضعیت", render: (r) => <Badge tone={r.done ? "good" : "neutral"}>{r.done ? "تکمیل" : "در جریان"}</Badge> },
            { header: "مطالعه", render: (r) => fmtDuration(sum(data.studyLogs.filter((l) => l.topicId === r.id).map((l) => l.minutes))) },
            { header: "مرور بعدی", render: (r) => <span className={r.reviewDate && r.reviewDate <= today() ? "text-bad" : ""}>{formatJ(r.reviewDate)}</span> },
            { header: "تکمیل", render: (r) => formatJ(r.doneDate), mobileHide: true },
          ]}
          rowActions={(r) => (<>
            <button className="grid size-9 place-items-center rounded-xl text-good hover:bg-surface-2" title="تکمیل/بازگشایی" onClick={() => store.update("topics", r.id, { done: !r.done, doneDate: !r.done ? today() : undefined })}><Check className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" title="یادداشت‌های موضوع" onClick={() => setTopicNotes(r.id)}><NotebookPen className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={() => swap(r, -1)} aria-label="بالا"><ArrowUp className="size-4" /></button>
            <button className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" onClick={() => swap(r, 1)} aria-label="پایین"><ArrowDown className="size-4" /></button></>)}
        />
      )}
      {tab === "main" && (main ? <div className="rounded-2xl border border-line p-4"><NoteView html={main.html || "<p>هنوز چیزی نوشته نشده.</p>"} /><Button className="mt-3" onClick={openMain}>ویرایش یادداشت اصلی</Button></div> : <Empty icon={<NotebookPen className="size-6" />} title="یادداشت اصلی این مهارت" text="خلاصه و نکات کلیدی مهارت را اینجا بنویسید." action={<Button onClick={openMain}>ایجاد یادداشت اصلی</Button>} />)}
      {tab === "notes" && <NotesGrid filter={(n) => n.skillId === skill.id && n.kind === "note"} create={() => newNote({ skillId: skill.id })} />}
      {tab === "study" && (
        <CrudView col="studyLogs" noun="زمان مطالعه" addLabel="ثبت مطالعه" fixed={{ skillId: skill.id }} filter={(r) => r.skillId === skill.id} sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
          fields={[{ key: "date", label: "تاریخ", type: "date", required: true }, { key: "minutes", label: "مدت (دقیقه)", type: "number", required: true, min: 1 }, { key: "topicId", label: "موضوع", type: "select", options: topics.map((t) => ({ value: t.id, label: t.title })) }, { key: "note", label: "توضیحات", type: "text" }]}
          columns={[{ header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "مدت", primary: true, render: (r) => fmtDuration(r.minutes) }, { header: "موضوع", render: (r) => topicTitle(data, r.topicId) ?? "—" }, { header: "توضیحات", render: (r) => r.note ?? "" }]} />
      )}
      <Modal open={!!mainNote} onClose={() => setMainNote(null)} title="یادداشت اصلی" wide>{mainNote && <NoteEditor note={mainNote} onClose={() => setMainNote(null)} />}</Modal>
      <Modal open={!!noteOf} onClose={() => setNoteOf(null)} title="یادداشت موضوع" wide>{noteOf && <NoteEditor note={noteOf} onClose={() => setNoteOf(null)} />}</Modal>
      <Modal open={!!topicNotes} onClose={() => setTopicNotes(null)} title={`یادداشت‌های موضوع: ${topicTitle(data, topicNotes ?? "") ?? ""}`} wide>
        {topicNotes && <NotesGrid filter={(n) => n.topicId === topicNotes} create={() => newNote({ skillId: skill.id, topicId: topicNotes })} />}
      </Modal>
    </div>
  );
}

function NotesGrid({ filter, create, showFilters }: { filter: (n: Rec<Note>) => boolean; create: () => Promise<Rec<Note>>; showFilters?: boolean }) {
  const data = useData();
  const [open, setOpen] = useState<Rec<Note> | null>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "fav" | "imp" | "arch">("all");
  const [cat, setCat] = useState("");
  const cats = Array.from(new Set(data.notes.map((n) => n.category).filter(Boolean))) as string[];
  const list = useMemo(() => {
    const nq = normalizeSearch(q);
    return data.notes.filter((n) => n.kind === "note" && filter(n))
      .filter((n) => (f === "arch" ? !!n.archived : !n.archived))
      .filter((n) => (f === "fav" ? n.favorite : f === "imp" ? n.important : true))
      .filter((n) => !cat || n.category === cat)
      .filter((n) => !nq || normalizeSearch(`${n.title} ${n.html} ${n.tags.join(" ")}`).includes(nq))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [data.notes, q, f, cat, filter]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="inp !w-auto min-w-44 flex-1 sm:max-w-64" placeholder="جستجو در یادداشت‌ها…" value={q} onChange={(e) => setQ(e.target.value)} />
        {showFilters && <Segmented value={f} onChange={setF} options={[{ value: "all", label: "همه" }, { value: "fav", label: "علاقه‌مندی" }, { value: "imp", label: "مهم" }, { value: "arch", label: "آرشیو" }]} />}
        {showFilters && cats.length > 0 && <select className="inp !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">دسته: همه</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>}
        <Button className="mr-auto" onClick={async () => setOpen(await create())}><Plus className="size-4" />یادداشت جدید</Button>
      </div>
      {list.length === 0 ? <div className="card"><Empty icon={<NotebookPen className="size-6" />} title="یادداشتی پیدا نشد" /></div> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((n) => (
            <div key={n.id} className="card flex cursor-pointer flex-col gap-2 p-4 transition hover:border-brand/50" onClick={() => setOpen(n)}>
              <div className="flex items-start justify-between gap-2"><b className="line-clamp-1">{n.title || "بدون عنوان"}</b><span className="flex gap-1">{n.favorite && <Star className="size-4 fill-warn text-warn" />}{n.important && <Badge tone="bad">مهم</Badge>}</span></div>
              <p className="line-clamp-3 text-sm text-muted">{stripHtml(n.html) || "—"}</p>
              <div className="mt-auto flex flex-wrap items-center gap-1.5">{n.tags.slice(0, 3).map((t) => <Badge key={t} tone="brand">{t}</Badge>)}<span className="mr-auto text-[11px] text-muted">{n.skillId ? data.skills.find((s) => s.id === n.skillId)?.title : ""} • {formatJ(n.updatedAt.slice(0, 10), "dayMonth")}</span>
                <button className="text-bad/80" aria-label="حذف" onClick={async (e) => { e.stopPropagation(); if (await confirmDialog("این یادداشت حذف شود؟")) store.remove("notes", n.id); }}><Trash2 className="size-4" /></button></div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title="ویرایش یادداشت" wide>{open && <NoteEditor note={open} onClose={() => setOpen(null)} />}</Modal>
    </div>
  );
}

function Skills() {
  const data = useData();
  const [open, setOpen] = useState<Rec<Skill> | null>(null);
  return (
    <>
      <CrudView col="skills" noun="مهارت" addLabel="مهارت جدید" onRowClick={setOpen} searchText={(r) => `${r.title} ${r.description ?? ""} ${r.category ?? ""}`} cascade={[["topics", "skillId"], ["studyPlans", "skillId"]]}
        defaults={() => ({ level: 1, targetLevel: 4, priority: "medium", status: "active", startDate: today() })}
        prepare={(r) => ({ ...r, level: String(r.level), targetLevel: String(r.targetLevel) })}
        fields={[
          { key: "title", label: "عنوان مهارت", type: "text", required: true }, { key: "description", label: "توضیحات", type: "textarea" },
          { key: "category", label: "دسته‌بندی", type: "text" }, { key: "image", label: "تصویر", type: "image" },
          { key: "level", label: "سطح فعلی", type: "select", required: true, options: LEVELS }, { key: "targetLevel", label: "سطح هدف", type: "select", required: true, options: LEVELS },
          { key: "startDate", label: "تاریخ شروع", type: "date" }, { key: "deadline", label: "مهلت", type: "date" },
          { key: "priority", label: "اولویت", type: "select", required: true, options: PRI }, { key: "status", label: "وضعیت", type: "select", required: true, options: SK_STATUS },
          { key: "resources", label: "منابع (هر منبع در یک خط)", type: "textarea" },
        ]}
        beforeSave={(v) => ({ ...v, level: Number(v.level), targetLevel: Number(v.targetLevel) })}
        columns={[
          { header: "مهارت", primary: true, render: (r) => <span className="flex items-center gap-2">{r.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.image} alt="" className="size-9 rounded-lg object-cover" />}<b>{r.title}</b></span> },
          { header: "دسته", render: (r) => r.category ?? "—" },
          { header: "سطح", render: (r) => `${fa(r.level)} ← ${fa(r.targetLevel)}` },
          { header: "مهلت", render: (r) => formatJ(r.deadline) },
          { header: "وضعیت", render: (r) => <Badge tone={r.status === "done" ? "good" : r.status === "paused" ? "neutral" : "info"}>{SK_STATUS.find((s) => s.value === r.status)?.label}</Badge> },
          { header: "پیشرفت", className: "min-w-36", render: (r) => <div className="flex items-center gap-2"><Progress value={skillProgress(r.id, data)} color="#0ea5a4" /><span className="text-xs">{fmtPct(skillProgress(r.id, data))}</span></div> },
        ]}
      />
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title} wide>{open && <SkillDetail skill={open} />}</Modal>
    </>
  );
}

function Study() {
  const data = useData();
  return (
    <CrudView col="studyLogs" noun="زمان مطالعه" addLabel="ثبت مطالعه" sort={(a, b) => (a.date < b.date ? 1 : -1)} defaults={() => ({ date: today() })}
      searchText={(r) => `${data.skills.find((s) => s.id === r.skillId)?.title ?? ""} ${topicTitle(data, r.topicId) ?? ""} ${r.note ?? ""}`}
      filters={[{ key: "skill", label: "مهارت", options: data.skills.map((s) => ({ value: s.id, label: s.title })), match: (r, v) => r.skillId === v }]}
      fields={[
        { key: "skillId", label: "مهارت", type: "ref", required: true, ref: { col: "skills", label: (r: { title: string }) => r.title } },
        { key: "topicId", label: "موضوع (اختیاری)", type: "ref", ref: { col: "topics", label: (r: { title: string }) => r.title } },
        { key: "date", label: "تاریخ", type: "date", required: true }, { key: "minutes", label: "مدت (دقیقه)", type: "number", required: true, min: 1 }, { key: "note", label: "توضیحات", type: "text" },
      ]}
      columns={[{ header: "تاریخ", render: (r) => formatJ(r.date) }, { header: "مهارت", primary: true, render: (r) => data.skills.find((s) => s.id === r.skillId)?.title ?? "—" }, { header: "موضوع", render: (r) => topicTitle(data, r.topicId) ?? "—" }, { header: "مدت", render: (r) => fmtDuration(r.minutes) }, { header: "توضیحات", render: (r) => r.note ?? "" }]}
    />
  );
}

function Planner() {
  const data = useData();
  const [add, setAdd] = useState<number | null>(null);
  const ws = startOfWeek(today());
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">برنامهٔ مطالعهٔ هفتگی تکرارشونده است و در «تقویم» نیز نمایش داده می‌شود.</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {WEEKDAYS.map((w, i) => {
          const plans = data.studyPlans.filter((p) => p.weekday === i).sort((a, b) => (a.startTime ?? "") < (b.startTime ?? "") ? -1 : 1);
          return (
            <Card key={w} title={`${w} • ${formatJ(addDays(ws, i), "dayMonth")}`} action={<Button variant="ghost" size="icon" onClick={() => setAdd(i)} aria-label="افزودن"><Plus className="size-4" /></Button>} className={addDays(ws, i) === today() ? "ring-2 ring-brand/40" : ""}>
              {plans.length === 0 ? <p className="text-sm text-muted">برنامه‌ای نیست</p> : <ul className="flex flex-col gap-2">{plans.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl bg-surface-2 p-2.5 text-sm"><BookOpen className="size-4 text-[#0ea5a4]" /><div className="min-w-0 flex-1"><div className="truncate font-medium">{data.skills.find((s) => s.id === p.skillId)?.title}{p.topicId && ` • ${topicTitle(data, p.topicId)}`}</div><div className="text-xs text-muted">{p.startTime ? fa(p.startTime) + " • " : ""}{fmtDuration(p.minutes)}</div></div><button onClick={() => store.remove("studyPlans", p.id)} className="text-bad/80" aria-label="حذف"><Trash2 className="size-4" /></button></li>))}</ul>}
            </Card>
          );
        })}
      </div>
      <Modal open={add != null} onClose={() => setAdd(null)} title={`افزودن به ${add != null ? WEEKDAYS[add] : ""}`}>
        {add != null && <DataForm compact initial={{ minutes: 45 }} fields={[
          { key: "skillId", label: "مهارت", type: "ref", required: true, ref: { col: "skills", label: (r: { title: string }) => r.title } },
          { key: "topicId", label: "موضوع (اختیاری)", type: "ref", ref: { col: "topics", label: (r: { title: string }) => r.title } },
          { key: "startTime", label: "ساعت شروع", type: "time" }, { key: "minutes", label: "مدت (دقیقه)", type: "number", required: true, min: 5 }, { key: "note", label: "توضیحات", type: "text" },
        ]} onCancel={() => setAdd(null)} onSubmit={async (v) => { await store.create("studyPlans", { skillId: v.skillId as string, topicId: v.topicId as string | undefined, weekday: add, startTime: v.startTime as string | undefined, minutes: v.minutes as number, note: v.note as string | undefined }); setAdd(null); toast.success("به برنامه اضافه شد"); }} />}
      </Modal>
    </div>
  );
}

function Analytics() {
  const data = useData();
  const [sel, setSel, range] = useRange("last30");
  const logs = data.studyLogs.filter((l) => inRange(l.date, range));
  const total = sum(logs.map((l) => l.minutes)) / 60;
  const prevH = sum(data.studyLogs.filter((l) => inRange(l.date, previousRange(sel.key, range))).map((l) => l.minutes)) / 60;
  const allH = sum(data.studyLogs.map((l) => l.minutes)) / 60;
  const daily = eachDay(range.from, range.to).slice(-60).map((d) => ({ label: formatJ(d, "dayMonth"), value: +(sum(data.studyLogs.filter((l) => l.date === d).map((l) => l.minutes)) / 60).toFixed(2) }));
  const weekly = Array.from({ length: 8 }, (_, i) => { const to = addDays(today(), -7 * (7 - i)); const from = addDays(to, -6); return { label: formatJ(from, "dayMonth"), value: +(sum(data.studyLogs.filter((l) => l.date >= from && l.date <= to).map((l) => l.minutes)) / 60).toFixed(1), days: new Set(data.studyLogs.filter((l) => l.date >= from && l.date <= to).map((l) => l.date)).size }; });
  const monthly = Array.from({ length: 6 }, (_, i) => { const m = addJMonths(today(), -(5 - i)); return { label: formatJ(m, "monthYear"), value: +(sum(data.studyLogs.filter((l) => l.date >= startOfJMonth(m) && l.date <= endOfJMonth(m)).map((l) => l.minutes)) / 60).toFixed(1) }; });
  return (
    <div className="flex flex-col gap-4">
      <RangePicker value={sel} onChange={setSel} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="مطالعه در بازه" value={`${fmtNum(total, 1)} ساعت`} delta={<DeltaBadge value={pctChange(total, prevH)} />} sub="نسبت به بازهٔ قبل" color="#0ea5a4" />
        <Stat label="مجموع کل" value={`${fmtNum(allH, 1)} ساعت`} />
        <Stat label="موضوعات تکمیل‌شده" value={fa(data.topics.filter((t) => t.done).length)} sub={`از ${fa(data.topics.length)}`} />
        <Stat label="تعداد یادداشت‌ها" value={fa(data.notes.filter((n) => n.kind !== "main" || n.html).length)} />
        <Stat label="روزهای مطالعه" value={fa(new Set(logs.map((l) => l.date)).size)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="ساعات روزانه"><SeriesChart kind="bar" data={daily} series={[{ key: "value", name: "ساعت", color: "#0ea5a4" }]} fmt={(n) => fmtNum(n, 1) + " ساعت"} /></Card>
        <Card title="ساعات هفتگی"><SeriesChart kind="bar" data={weekly} series={[{ key: "value", name: "ساعت", color: "#6d5efc" }]} fmt={(n) => fmtNum(n, 1) + " ساعت"} /></Card>
        <Card title="استمرار مطالعه (تعداد روزهای مطالعه در هفته)"><SeriesChart kind="line" data={weekly} series={[{ key: "days", name: "روز", color: "#f5a524" }]} /></Card>
        <Card title="مقایسه ماهانه"><SeriesChart kind="bar" data={monthly} series={[{ key: "value", name: "ساعت", color: "#14b57e" }]} fmt={(n) => fmtNum(n, 1) + " ساعت"} /></Card>
        <Card title="پیشرفت مهارت‌ها" className="lg:col-span-2"><ul className="grid gap-3 md:grid-cols-2">{data.skills.map((s) => <li key={s.id}><div className="mb-1 flex justify-between text-sm"><span>{s.title}</span><span className="text-muted">{fmtPct(skillProgress(s.id, data))}</span></div><Progress value={skillProgress(s.id, data)} color="#0ea5a4" /></li>)}{data.skills.length === 0 && <Empty title="مهارتی ثبت نشده" />}</ul></Card>
      </div>
    </div>
  );
}

function LearningDashboard() {
  const data = useData();
  const due = data.topics.filter((t) => t.reviewDate && t.reviewDate <= today() && !data.skills.find((s) => s.id === t.skillId && s.status === "done"));
  return (
    <div className="flex flex-col gap-5">
      {due.length > 0 && <Card title={`موضوعات سررسید مرور (${fa(due.length)})`}><ul className="flex flex-wrap gap-2">{due.map((t) => <li key={t.id}><Badge tone="warn">{data.skills.find((s) => s.id === t.skillId)?.title} ← {t.title} • {formatJ(t.reviewDate, "dayMonth")}</Badge></li>)}</ul></Card>}
      <DashboardGrid scope="learning" builtins={SCOPE_BUILTINS.learning} defaultRange="last30" />
    </div>
  );
}

export default function LearningModule({ sub }: { sub?: string }) {
  const tab = useTab("learning", sub);
  return (
    <ModuleFrame mod="learning" sub={sub}>
      {tab === "dashboard" && <LearningDashboard />}
      {tab === "skills" && <Skills />}
      {tab === "knowledge" && <NotesGrid showFilters filter={() => true} create={() => newNote()} />}
      {tab === "study" && <Study />}
      {tab === "planner" && <Planner />}
      {tab === "analytics" && <Analytics />}
    </ModuleFrame>
  );
}
