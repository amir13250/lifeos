"use client";
import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Snowflake, StickyNote } from "lucide-react";
import { useData, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Habit, Rec } from "@/core/db/types";
import { fa, fmtNum, fmtPct } from "@/core/lib/fa";
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, addJMonths, endOfJMonth, formatJ, fromJ, jMonthLen, jParts, startOfJMonth, today, weekdayIndex, eachDay } from "@/core/lib/jalali";
import { inRange, previousRange } from "@/core/lib/ranges";
import { avg, cn, pctChange } from "@/core/lib/utils";
import { SeriesChart } from "@/core/ui/charts";
import { CrudView } from "@/core/ui/crud";
import { NumberInput } from "@/core/ui/form";
import { Badge, Button, Card, DeltaBadge, Empty, Modal, Progress, Ring, Stat } from "@/core/ui/kit";
import { RangePicker, useRange } from "@/core/ui/range";
import { toast } from "@/core/ui/toast";
import { DashboardGrid } from "@/dashboard/DashboardGrid";
import { SCOPE_BUILTINS } from "@/dashboard/defs";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { dayCompletion, dayStatus, freezesUsedInMonth, indexLogs, isDoneValue, isFlex, levelInfo, logId, streakInfo, totalXp, valueProgress, XP_RULES, type DayStatus } from "./logic";

const PRI = [{ value: "low", label: "کم" }, { value: "medium", label: "متوسط" }, { value: "high", label: "زیاد" }];
const TYPES = [{ value: "boolean", label: "بله/خیر" }, { value: "number", label: "عددی" }, { value: "duration", label: "مدت‌زمان (دقیقه)" }, { value: "count", label: "تعداد دفعات" }];
const SCHED = [{ value: "daily", label: "روزانه" }, { value: "weekdays", label: "روزهای مشخص هفته" }, { value: "weekly_n", label: "چند بار در هفته" }, { value: "monthly_n", label: "چند بار در ماه" }, { value: "custom", label: "بازه سفارشی (روزانه)" }];
const schedText = (h: Habit) => h.schedule === "daily" ? "هر روز" : h.schedule === "weekdays" ? (h.days ?? []).map((d) => WEEKDAYS[d]).join("، ") : h.schedule === "weekly_n" ? `${fa(h.timesPer ?? 1)} بار در هفته` : h.schedule === "monthly_n" ? `${fa(h.timesPer ?? 1)} بار در ماه` : `${formatJ(h.startDate, "dayMonth")} تا ${formatJ(h.endDate, "dayMonth")}`;

async function saveLog(h: Rec<Habit>, date: string, value: number, note?: string) {
  await store.upsert("habitLogs", logId(h.id, date), { habitId: h.id, date, kind: "log", value, done: isDoneValue(h, value), note });
}
async function clearLog(h: Rec<Habit>, date: string) {
  await store.remove("habitLogs", logId(h.id, date));
}

function TodayTracker() {
  const data = useData();
  const [prefs] = usePrefs();
  const [date, setDate] = useState(today());
  const idx = useMemo(() => indexLogs(data.habitLogs), [data.habitLogs]);
  const hs = data.habits.filter((h) => h.active && (dayStatus(h, date, idx) !== "na" || idx.get(h.id)?.get(date)));
  const c = dayCompletion(data.habits, date, idx);
  const [noteFor, setNoteFor] = useState<Rec<Habit> | null>(null);
  const [vals, setVals] = useState<Record<string, number | undefined>>({});
  async function freeze(h: Rec<Habit>) {
    if (freezesUsedInMonth(data.habitLogs, h.id, date) >= prefs.freezePerMonth) return toast.error(`سقف روزهای استراحت این ماه (${fa(prefs.freezePerMonth)} روز) پر شده است`);
    await store.upsert("habitLogs", logId(h.id, date), { habitId: h.id, date, kind: "freeze", value: 0, done: false });
    toast.success("روز استراحت ثبت شد؛ استمرار حفظ می‌شود");
  }
  return (
    <Card title="ثبت عادت‌ها" action={<div className="flex items-center gap-1"><Button variant="ghost" size="icon" onClick={() => setDate(addDays(date, -1))} aria-label="روز قبل"><ChevronRight className="size-5" /></Button><span className="min-w-28 text-center text-sm font-medium">{date === today() ? "امروز" : formatJ(date, "dayMonth")}</span><Button variant="ghost" size="icon" onClick={() => setDate(addDays(date, 1))} disabled={date >= today()} aria-label="روز بعد"><ChevronLeft className="size-5" /></Button></div>}>
      <div className="mb-4 flex items-center gap-4"><Ring value={c.pct ?? 0} size={72} stroke={8} color="#f5a524"><span className="text-sm font-bold">{c.pct == null ? "—" : fmtPct(c.pct)}</span></Ring><div className="text-sm"><b>{fa(c.done)}</b> از <b>{fa(c.scheduled)}</b> عادت برنامه‌ریزی‌شده انجام شد<div className="text-xs text-muted">فقط عادت‌های برنامه‌ریزی‌شدهٔ این روز در درصد تکمیل حساب می‌شوند.</div></div></div>
      {hs.length === 0 ? <Empty title="عادتی برای این روز برنامه‌ریزی نشده" text="از «مدیریت عادت‌ها» عادت جدید بسازید." /> : (
        <ul className="flex flex-col gap-2.5">
          {hs.map((h) => {
            const l = idx.get(h.id)?.get(date);
            const st = dayStatus(h, date, idx);
            const sk = streakInfo(h, idx);
            const v = vals[h.id] ?? l?.value ?? 0;
            return (
              <li key={h.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3" style={st === "done" ? { background: `color-mix(in srgb, ${h.color} 12%, transparent)`, borderColor: h.color } : undefined}>
                <span className="grid size-11 place-items-center rounded-2xl text-xl" style={{ background: `color-mix(in srgb, ${h.color} 20%, transparent)` }}>{h.icon}</span>
                <div className="min-w-32 flex-1">
                  <div className="font-bold">{h.name}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted"><span>🔥 {fa(sk.current)} {sk.unit}</span>{st === "rest" && <Badge tone="info">روز استراحت</Badge>}{h.type !== "boolean" && <span>هدف: {fmtNum(h.target)} {h.unit}</span>}</div>
                  {h.type !== "boolean" && <Progress className="mt-1.5" value={valueProgress(h, v)} color={h.color} height={6} />}
                </div>
                {h.type === "boolean" ? (
                  <button onClick={() => (st === "done" ? clearLog(h, date) : saveLog(h, date, 1, l?.note))} className={cn("grid size-11 place-items-center rounded-2xl border-2 transition active:scale-90", st === "done" ? "border-transparent text-white" : "border-line")} style={st === "done" ? { background: h.color } : undefined} aria-label="انجام شد">{st === "done" && <Check className="size-6" />}</button>
                ) : (
                  <div className="flex items-center gap-1.5"><div className="w-24"><NumberInput value={v || undefined} onChange={(n) => setVals({ ...vals, [h.id]: n })} suffix={h.type === "duration" ? "د" : undefined} /></div>{h.type === "count" && <Button variant="soft" size="sm" onClick={() => saveLog(h, date, (l?.value ?? 0) + 1, l?.note)}>+۱</Button>}<Button size="sm" onClick={() => saveLog(h, date, v, l?.note).then(() => setVals({ ...vals, [h.id]: undefined }))}>ثبت</Button></div>
                )}
                <div className="flex">
                  <button onClick={() => setNoteFor(h)} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2" title="یادداشت"><StickyNote className="size-4" /></button>
                  {st !== "done" && st !== "rest" && <button onClick={() => freeze(h)} className="grid size-9 place-items-center rounded-xl text-info hover:bg-surface-2" title="روز استراحت (Habit Freeze)"><Snowflake className="size-4" /></button>}
                  {st === "rest" && <button onClick={() => clearLog(h, date)} className="rounded-xl px-2 text-xs text-muted hover:bg-surface-2">لغو</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!noteFor} onClose={() => setNoteFor(null)} title={`یادداشت: ${noteFor?.name}`}>
        {noteFor && <NoteEditor h={noteFor} date={date} onDone={() => setNoteFor(null)} />}
      </Modal>
    </Card>
  );
}
function NoteEditor({ h, date, onDone }: { h: Rec<Habit>; date: string; onDone: () => void }) {
  const l = store.get("habitLogs", logId(h.id, date));
  const [t, setT] = useState(l?.note ?? "");
  return (<div className="flex flex-col gap-3"><textarea className="inp" value={t} onChange={(e) => setT(e.target.value)} placeholder="یادداشت این روز…" /><div className="flex justify-end"><Button onClick={async () => { await store.upsert("habitLogs", logId(h.id, date), { habitId: h.id, date, kind: l?.kind ?? "log", value: l?.value ?? 0, done: l?.done ?? false, note: t }); toast.success("ذخیره شد"); onDone(); }}>ذخیره</Button></div></div>);
}

function Manage() {
  const data = useData();
  const idx = indexLogs(data.habitLogs);
  const xp = totalXp(data.habits, data.habitLogs);
  const lv = levelInfo(xp);
  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-wrap items-center gap-4 p-4"><Ring value={lv.progress} size={72} stroke={8} color="#f5a524"><b>{fa(lv.level)}</b></Ring><div className="text-sm"><b>سطح {fa(lv.level)} • {fa(xp)} XP</b><div className="text-xs text-muted">قوانین: هر انجام ({fa(XP_RULES.base)} XP × ضریب اولویت: کم ×۱، متوسط ×۱٫۲۵، زیاد ×۱٫۵) + پاداش روز کامل ({fa(XP_RULES.fullDayBonus)} XP). سطح n از {fa(XP_RULES.levelBase)}×(n−۱)² XP شروع می‌شود.</div></div></div>
      <CrudView col="habits" noun="عادت" addLabel="عادت جدید" searchText={(r) => r.name + (r.category ?? "")} cascade={[["habitLogs", "habitId"]]}
        defaults={() => ({ icon: "✅", color: "#f5a524", startDate: today(), priority: "medium", type: "boolean", target: 1, schedule: "daily", active: true })}
        fields={[
          { key: "name", label: "نام عادت", type: "text", required: true },
          { key: "description", label: "توضیحات", type: "text" },
          { key: "icon", label: "آیکون", type: "emoji" },
          { key: "color", label: "رنگ", type: "color" },
          { key: "category", label: "دسته‌بندی", type: "text" },
          { key: "startDate", label: "تاریخ شروع", type: "date", required: true },
          { key: "priority", label: "اولویت", type: "select", required: true, options: PRI },
          { key: "type", label: "نوع اندازه‌گیری", type: "select", required: true, options: TYPES },
          { key: "target", label: "هدف (مقدار روزانه)", type: "number", min: 0.1, showIf: (v) => v.type !== "boolean" },
          { key: "unit", label: "واحد", type: "text", showIf: (v) => v.type === "number" || v.type === "count" },
          { key: "schedule", label: "زمان‌بندی", type: "select", required: true, options: SCHED },
          { key: "days", label: "روزهای هفته", type: "weekdays", showIf: (v) => v.schedule === "weekdays" },
          { key: "timesPer", label: "تعداد دفعات", type: "number", min: 1, showIf: (v) => v.schedule === "weekly_n" || v.schedule === "monthly_n" },
          { key: "endDate", label: "تاریخ پایان بازه", type: "date", showIf: (v) => v.schedule === "custom", required: false },
          { key: "active", label: "فعال", type: "bool" },
        ]}
        validate={(v) => (v.schedule === "weekdays" && !(v.days as number[] | undefined)?.length ? { days: "حداقل یک روز را انتخاب کنید" } : v.schedule === "custom" && !v.endDate ? { endDate: "تاریخ پایان را مشخص کنید" } : undefined)}
        columns={[
          { header: "عادت", primary: true, render: (r) => <span className="flex items-center gap-2"><span>{r.icon}</span><b>{r.name}</b>{!r.active && <Badge>غیرفعال</Badge>}</span> },
          { header: "زمان‌بندی", render: (r) => schedText(r) },
          { header: "هدف", render: (r) => (r.type === "boolean" ? "بله/خیر" : `${fmtNum(r.target)} ${r.type === "duration" ? "دقیقه" : r.unit ?? ""}`) },
          { header: "استمرار فعلی / بهترین", render: (r) => { const s = streakInfo(r, idx); return `${fa(s.current)} / ${fa(s.best)} ${s.unit}`; } },
          { header: "موفق / ناموفق", render: (r) => { const s = streakInfo(r, idx); return <span><span className="text-good">{fa(s.success)}</span> / <span className="text-bad">{fa(s.failed)}</span></span>; } },
        ]}
      />
    </div>
  );
}

const STATUS_STYLE: Record<DayStatus, string> = { done: "text-white", missed: "bg-bad/15 text-bad", rest: "bg-info/20 text-info", pending: "ring-2 ring-brand/50", na: "text-muted/40" };
function CalendarTab() {
  const data = useData();
  const idx = indexLogs(data.habitLogs);
  const [hid, setHid] = useState<string>("all");
  const [month, setMonth] = useState(today());
  const [edit, setEdit] = useState<string | null>(null);
  const jp = jParts(month);
  const len = jMonthLen(jp.jy, jp.jm);
  const lead = weekdayIndex(fromJ(jp.jy, jp.jm, 1));
  const cells = [...Array(lead).fill(null), ...Array.from({ length: len }, (_, i) => fromJ(jp.jy, jp.jm, i + 1))] as (string | null)[];
  const h = data.habits.find((x) => x.id === hid);
  const recent = [...data.habitLogs].filter((l) => l.kind === "log" && l.note).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="تقویم عادت‌ها" action={<select className="inp !w-auto" value={hid} onChange={(e) => setHid(e.target.value)}><option value="all">همهٔ عادت‌ها</option>{data.habits.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.name}</option>)}</select>}>
        <div className="mb-3 flex items-center justify-between"><Button variant="ghost" size="icon" onClick={() => setMonth(addJMonths(month, -1))}><ChevronRight className="size-5" /></Button><b>{formatJ(month, "monthYear")}</b><Button variant="ghost" size="icon" onClick={() => setMonth(addJMonths(month, 1))}><ChevronLeft className="size-5" /></Button></div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted">{WEEKDAYS_SHORT.map((w) => <div key={w}>{w}</div>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {cells.map((d, i) => {
            if (!d) return <div key={i} />;
            if (h) { const st = dayStatus(h, d, idx); return <button key={d} onClick={() => setEdit(d)} className={cn("aspect-square rounded-xl text-sm transition hover:scale-105", STATUS_STYLE[st])} style={st === "done" ? { background: h.color } : undefined}>{fa(jParts(d).jd)}</button>; }
            const c = dayCompletion(data.habits, d, idx);
            return <div key={d} className="aspect-square rounded-xl text-center text-sm leading-[2.6]" style={c.pct == null ? { opacity: 0.35 } : { background: `color-mix(in srgb, var(--good) ${Math.round(c.pct * 0.8)}%, var(--surface-2))`, color: c.pct > 60 ? "#fff" : undefined }} title={c.pct == null ? "" : `${fa(c.done)}/${fa(c.scheduled)}`}>{fa(jParts(d).jd)}</div>;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted"><span>■ انجام‌شده</span><span className="text-bad">■ انجام‌نشده</span><span className="text-info">■ استراحت</span><span>○ امروز/آینده</span></div>
        {!h && <p className="mt-2 text-xs text-muted">برای ویرایش روزها، یک عادت مشخص را انتخاب کنید. در نمای «همه»، پررنگی هر روز درصد تکمیل است.</p>}
      </Card>
      <Card title="تاریخچهٔ یادداشت‌ها">
        {recent.length === 0 ? <Empty title="یادداشتی ثبت نشده" /> : <ul className="divide-y divide-line">{recent.map((l) => <li key={l.id} className="py-2 text-sm"><div className="text-xs text-muted">{formatJ(l.date)} • {data.habits.find((x) => x.id === l.habitId)?.name}</div>{l.note}</li>)}</ul>}
      </Card>
      <Modal open={!!edit && !!h} onClose={() => setEdit(null)} title={edit && h ? `${h.name} • ${formatJ(edit, "weekday")}` : ""}>
        {edit && h && <DayEditor h={h} date={edit} onDone={() => setEdit(null)} />}
      </Modal>
    </div>
  );
}
function DayEditor({ h, date, onDone }: { h: Rec<Habit>; date: string; onDone: () => void }) {
  const l = store.get("habitLogs", logId(h.id, date));
  const [v, setV] = useState<number | undefined>(l?.value || (h.type === "boolean" ? 1 : h.target));
  const [note, setNote] = useState(l?.note ?? "");
  return (
    <div className="flex flex-col gap-3">
      {h.type !== "boolean" && <div><label className="mb-1 block text-xs text-muted">مقدار ({h.type === "duration" ? "دقیقه" : h.unit ?? ""})</label><NumberInput value={v} onChange={setV} /></div>}
      <textarea className="inp" placeholder="یادداشت" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap justify-end gap-2">
        {l && <Button variant="danger" onClick={async () => { await clearLog(h, date); onDone(); }}>حذف ثبت</Button>}
        <Button variant="soft" onClick={async () => { await store.upsert("habitLogs", logId(h.id, date), { habitId: h.id, date, kind: "freeze", value: 0, done: false, note }); onDone(); }}><Snowflake className="size-4" />روز استراحت</Button>
        <Button onClick={async () => { await saveLog(h, date, h.type === "boolean" ? 1 : v ?? 0, note); onDone(); }}>ثبت انجام</Button>
      </div>
    </div>
  );
}

function Analytics() {
  const data = useData();
  const idx = indexLogs(data.habitLogs);
  const [sel, setSel, range] = useRange("last30");
  const days = eachDay(range.from, range.to < today() ? range.to : today());
  const daily = days.map((d) => ({ label: formatJ(d, "dayMonth"), value: dayCompletion(data.habits, d, idx).pct })).filter((x) => x.value != null);
  const avgPct = avg(daily.map((x) => x.value!));
  const prevR = previousRange(sel.key, range);
  const prevAvg = avg(eachDay(prevR.from, prevR.to).map((d) => dayCompletion(data.habits, d, idx).pct).filter((x): x is number => x != null));
  const per = data.habits.map((h) => { let s = 0, d = 0; for (const x of days) { const c = dayCompletion([h], x, idx); s += c.scheduled; d += c.done; } return { h, s, d, pct: s ? (d / s) * 100 : null }; }).filter((x) => x.pct != null).sort((a, b) => b.pct! - a.pct!);
  const weeks = Array.from({ length: 8 }, (_, i) => { const to = addDays(today(), -7 * (7 - i)); const from = addDays(to, -6); return { label: formatJ(from, "dayMonth"), value: Math.round(avg(eachDay(from, to).map((d) => dayCompletion(data.habits, d, idx).pct).filter((x): x is number => x != null)) ?? 0) }; });
  const months = Array.from({ length: 6 }, (_, i) => { const m = addJMonths(today(), -(5 - i)); const to = endOfJMonth(m) > today() ? today() : endOfJMonth(m); return { label: formatJ(m, "monthYear"), value: Math.round(avg(eachDay(startOfJMonth(m), to).map((d) => dayCompletion(data.habits, d, idx).pct).filter((x): x is number => x != null)) ?? 0) }; });
  return (
    <div className="flex flex-col gap-4">
      <RangePicker value={sel} onChange={setSel} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="میانگین موفقیت" value={fmtPct(avgPct)} delta={<DeltaBadge value={pctChange(avgPct, prevAvg)} />} sub="نسبت به بازهٔ قبل" />
        <Stat label="عادت‌های فعال" value={fa(data.habits.filter((h) => h.active).length)} />
        <Stat label="بهترین عادت" value={per[0] ? `${per[0].h.icon} ${per[0].h.name}` : "—"} sub={per[0] ? fmtPct(per[0].pct) : undefined} color="#14b57e" />
        <Stat label="ضعیف‌ترین عادت" value={per.length ? `${per[per.length - 1].h.icon} ${per[per.length - 1].h.name}` : "—"} sub={per.length ? fmtPct(per[per.length - 1].pct) : undefined} color="#ef4468" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="عملکرد روزانه"><SeriesChart data={daily} series={[{ key: "value", name: "درصد تکمیل", color: "#f5a524" }]} kind="area" fmt={(n) => fmtPct(n)} /></Card>
        <Card title="عملکرد هفتگی (۸ هفته اخیر)"><SeriesChart data={weeks} kind="bar" series={[{ key: "value", name: "درصد", color: "#6d5efc" }]} fmt={(n) => fmtPct(n)} /></Card>
        <Card title="مقایسه ماهانه (۶ ماه اخیر)"><SeriesChart data={months} kind="bar" series={[{ key: "value", name: "درصد", color: "#14b57e" }]} fmt={(n) => fmtPct(n)} /></Card>
        <Card title="درصد موفقیت هر عادت"><ul className="flex flex-col gap-2.5">{per.map(({ h, pct, d, s }) => <li key={h.id}><div className="mb-1 flex justify-between text-sm"><span>{h.icon} {h.name}</span><span className="text-muted">{fa(d)}/{fa(s)} • {fmtPct(pct)}</span></div><Progress value={pct!} color={h.color} /></li>)}{per.length === 0 && <Empty title="داده‌ای نیست" />}</ul></Card>
      </div>
    </div>
  );
}

export default function HabitsModule({ sub }: { sub?: string }) {
  const tab = useTab("habits", sub);
  return (
    <ModuleFrame mod="habits" sub={sub}>
      {tab === "dashboard" && <div className="flex flex-col gap-5"><TodayTracker /><DashboardGrid scope="habits" builtins={SCOPE_BUILTINS.habits} defaultRange="last30" /></div>}
      {tab === "manage" && <Manage />}
      {tab === "calendar" && <CalendarTab />}
      {tab === "analytics" && <Analytics />}
    </ModuleFrame>
  );
}
export { inRange, isFlex };
