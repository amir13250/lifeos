"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useData, usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { CalEvent, Rec } from "@/core/db/types";
import { FEED_COLORS, FEED_LABELS, buildFeed, type FeedItem, type FeedKind } from "@/core/calendarFeed";
import { addDays, addJMonths, endOfJMonth, formatJ, startOfJMonth, startOfWeek, today } from "@/core/lib/jalali";
import { cn } from "@/core/lib/utils";
import { CalendarBoard, type CalView } from "@/core/ui/calboard";
import { DataForm } from "@/core/ui/form";
import { Button, Modal } from "@/core/ui/kit";
import { confirmDialog, toast } from "@/core/ui/toast";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { TaskEditor } from "../tasks/editor";
import type { Task } from "@/core/db/types";

const EVENT_FIELDS = [
  { key: "title", label: "عنوان", type: "text" as const, required: true },
  { key: "date", label: "تاریخ", type: "date" as const, required: true },
  { key: "endDate", label: "تاریخ پایان (رویداد چندروزه)", type: "date" as const },
  { key: "allDay", label: "تمام‌روز", type: "bool" as const },
  { key: "start", label: "از ساعت", type: "time" as const, showIf: (v: Record<string, unknown>) => !v.allDay },
  { key: "end", label: "تا ساعت", type: "time" as const, showIf: (v: Record<string, unknown>) => !v.allDay },
  { key: "color", label: "رنگ", type: "color" as const },
  { key: "location", label: "مکان", type: "text" as const },
  { key: "note", label: "توضیحات", type: "textarea" as const },
];

export default function CalendarModule({ sub }: { sub?: string }) {
  const view = useTab("calendar", sub) as CalView;
  const data = useData();
  const [prefs] = usePrefs();
  const [cursor, setCursor] = useState(today());
  const [off, setOff] = useState<Set<FeedKind>>(new Set());
  const [ev, setEv] = useState<{ event?: Rec<CalEvent>; defaults?: Partial<CalEvent> } | null>(null);
  const [detail, setDetail] = useState<FeedItem | null>(null);
  const [taskEd, setTaskEd] = useState<Rec<Task> | null>(null);
  const range = useMemo(() => view === "month" ? { from: addDays(startOfWeek(startOfJMonth(cursor)), 0), to: addDays(startOfWeek(endOfJMonth(cursor)), 6) } : view === "week" ? { from: startOfWeek(cursor), to: addDays(startOfWeek(cursor), 6) } : { from: cursor, to: cursor }, [view, cursor]);
  const items = useMemo(() => buildFeed(data, range, prefs.baseCurrency).filter((i) => !off.has(i.kind)), [data, range, prefs.baseCurrency, off]);
  const step = (d: number) => setCursor(view === "month" ? addJMonths(cursor, d) : addDays(cursor, view === "week" ? 7 * d : d));
  const title = view === "month" ? formatJ(cursor, "monthYear") : view === "week" ? `${formatJ(range.from, "dayMonth")} تا ${formatJ(range.to)}` : formatJ(cursor, "withWeekday");
  const open = (i: FeedItem) => {
    if (i.editable?.col === "events") { const e = store.get("events", i.editable.id); if (e) return setEv({ event: e }); }
    if (i.editable?.col === "tasks") { const t = store.get("tasks", i.editable.id); if (t) return setTaskEd(t); }
    setDetail(i);
  };
  return (
    <ModuleFrame mod="calendar" sub={sub} actions={<Button onClick={() => setEv({ defaults: { date: cursor } })}><Plus className="size-4" />رویداد جدید</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label="قبلی"><ChevronRight className="size-5" /></Button>
        <b className="min-w-48 text-center text-lg">{title}</b>
        <Button variant="outline" size="icon" onClick={() => step(1)} aria-label="بعدی"><ChevronLeft className="size-5" /></Button>
        <Button variant="ghost" size="sm" onClick={() => setCursor(today())}>امروز</Button>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {(Object.keys(FEED_LABELS) as FeedKind[]).map((k) => (
          <button key={k} onClick={() => setOff((p) => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; })} className={cn("flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition", off.has(k) ? "border-line text-muted opacity-60" : "border-transparent text-white")} style={off.has(k) ? undefined : { background: FEED_COLORS[k] }}>{FEED_LABELS[k]}</button>
        ))}
      </div>
      <CalendarBoard view={view} cursor={cursor} items={items} onOpen={open} onCreate={(d, s) => setEv({ defaults: { date: d, start: s, end: s ? `${String(Math.min(23, +s.slice(0, 2) + 1)).padStart(2, "0")}:00` : undefined, allDay: !s } })} onMoved={() => toast.success("جابه‌جا شد")} />
      <p className="mt-2 text-xs text-muted">رویدادهای شخصی و وظایف را با کشیدن و رها کردن جابه‌جا کنید؛ سایر موارد از ماژول مربوط خوانده می‌شوند.</p>

      <Modal open={!!ev} onClose={() => setEv(null)} title={ev?.event ? "ویرایش رویداد" : "رویداد شخصی جدید"}
        footer={ev?.event && <Button variant="danger" onClick={async () => { if (await confirmDialog("این رویداد حذف شود؟")) { await store.remove("events", ev.event!.id); setEv(null); toast.success("حذف شد"); } }}><Trash2 className="size-4" />حذف</Button>}>
        {ev && <DataForm fields={EVENT_FIELDS} initial={ev.event ?? { allDay: true, color: "#f97316", ...ev.defaults }} onCancel={() => setEv(null)}
          validate={(v) => (v.endDate && (v.endDate as string) < (v.date as string) ? { endDate: "تاریخ پایان قبل از شروع است" } : v.start && v.end && (v.end as string) <= (v.start as string) ? { end: "ساعت پایان باید بعد از شروع باشد" } : undefined)}
          onSubmit={async (v) => { const d = v as unknown as CalEvent; if (ev.event) await store.update("events", ev.event.id, d); else await store.create("events", d); setEv(null); toast.success("ذخیره شد"); }} />}
      </Modal>
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.title}>
        {detail && <div className="flex flex-col gap-3 text-sm"><div><b>نوع: </b>{FEED_LABELS[detail.kind]}</div><div><b>تاریخ: </b>{formatJ(detail.date, "withWeekday")}</div>{detail.start && <div><b>ساعت: </b>{detail.start}{detail.end ? ` تا ${detail.end}` : ""}</div>}{detail.meta && <div><b>توضیح: </b>{detail.meta}</div>}<Link href={detail.href} className="self-start rounded-xl bg-brand px-4 py-2 text-white">رفتن به صفحه مربوط</Link></div>}
      </Modal>
      {taskEd && <TaskEditor task={taskEd} onClose={() => setTaskEd(null)} />}
    </ModuleFrame>
  );
}
