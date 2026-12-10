"use client";
import { useState } from "react";
import { store } from "../db/store";
import type { Rec, Task, CalEvent } from "../db/types";
import { FEED_LABELS, itemsOnDay, type FeedItem } from "../calendarFeed";
import { fa } from "../lib/fa";
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, diffDays, eachDay, endOfJMonth, formatJ, fromJ, jParts, minToTime, startOfJMonth, startOfWeek, timeToMin, today, weekdayIndex } from "../lib/jalali";
import { cn } from "../lib/utils";

export type CalView = "month" | "week" | "day";

/** جابه‌جایی آیتم‌های قابل ویرایش (رویداد شخصی/وظیفه) */
export async function moveFeedItem(i: FeedItem, date: string, start?: string): Promise<boolean> {
  if (!i.editable) return false;
  if (i.editable.col === "events") {
    const e = store.get("events", i.editable.id);
    if (!e) return false;
    const patch: Partial<CalEvent> = { date, endDate: e.endDate ? addDays(e.endDate, diffDays(e.date, date)) : undefined };
    if (start && !e.allDay) {
      const dur = e.start && e.end ? timeToMin(e.end) - timeToMin(e.start) : 60;
      patch.start = start;
      patch.end = minToTime(timeToMin(start) + dur);
    }
    await store.update("events", e.id, patch);
  } else {
    const t = store.get("tasks", i.editable.id) as Rec<Task> | undefined;
    if (!t) return false;
    if (start || t.blockDate) {
      const dur = t.blockStart && t.blockEnd ? timeToMin(t.blockEnd) - timeToMin(t.blockStart) : t.estimateMin || 60;
      const s = start ?? t.blockStart;
      await store.update("tasks", t.id, { blockDate: date, blockStart: s, blockEnd: s ? minToTime(timeToMin(s) + dur) : undefined });
    } else await store.update("tasks", t.id, { due: date });
  }
  return true;
}

function Chip({ i, onOpen, onDrag }: { i: FeedItem; onOpen: (i: FeedItem) => void; onDrag: (i: FeedItem | null) => void }) {
  return (
    <button
      draggable={!!i.editable}
      onDragStart={(e) => { e.stopPropagation(); onDrag(i); }}
      onDragEnd={() => onDrag(null)}
      onClick={(e) => { e.stopPropagation(); onOpen(i); }}
      title={`${FEED_LABELS[i.kind]}: ${i.title}`}
      className={cn("flex w-full items-center gap-1 truncate rounded-lg px-1.5 py-0.5 text-right text-[11px] font-medium leading-5 transition hover:brightness-95", i.done && "line-through opacity-60", i.editable && "cursor-grab")}
      style={{ background: `color-mix(in srgb, ${i.color} 18%, transparent)`, color: i.color, borderRight: `3px solid ${i.color}` }}
    >
      {i.start && <span className="shrink-0 opacity-80">{fa(i.start)}</span>}
      <span className="truncate">{i.title}</span>
    </button>
  );
}

export function CalendarBoard({ view, cursor, items, onOpen, onCreate, onMoved }: { view: CalView; cursor: string; items: FeedItem[]; onOpen: (i: FeedItem) => void; onCreate?: (date: string, start?: string) => void; onMoved?: () => void }) {
  const [drag, setDrag] = useState<FeedItem | null>(null);
  const drop = async (date: string, start?: string) => {
    if (!drag) return;
    const ok = await moveFeedItem(drag, date, start);
    setDrag(null);
    if (ok) onMoved?.();
  };
  const t = today();

  if (view === "month") {
    const jp = jParts(cursor);
    const first = startOfJMonth(cursor);
    const last = endOfJMonth(cursor);
    const start = startOfWeek(first);
    const days = eachDay(start, addDays(startOfWeek(last), 6));
    return (
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line bg-surface-2 text-center text-xs font-medium text-muted">{WEEKDAYS.map((w, i) => <div key={w} className="py-2"><span className="hidden sm:inline">{w}</span><span className="sm:hidden">{WEEKDAYS_SHORT[i]}</span></div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const inMonth = jParts(d).jm === jp.jm;
            const its = itemsOnDay(items, d);
            return (
              <div key={d} onDragOver={(e) => drag && e.preventDefault()} onDrop={() => drop(d)} onClick={() => onCreate?.(d)} className={cn("min-h-[5.2rem] cursor-pointer border-b border-l border-line p-1 transition hover:bg-brand-soft/30 sm:min-h-28", !inMonth && "bg-surface-2/40 opacity-50")}>
                <div className={cn("mb-0.5 grid size-6 place-items-center rounded-full text-xs", d === t && "bg-brand font-bold text-white", weekdayIndex(d) === 6 && d !== t && "text-bad")}>{fa(jParts(d).jd)}</div>
                <div className="flex flex-col gap-0.5">
                  {its.slice(0, 3).map((i) => <Chip key={i.id} i={i} onOpen={onOpen} onDrag={setDrag} />)}
                  {its.length > 3 && <span className="px-1 text-[10px] text-muted">+{fa(its.length - 3)} مورد دیگر</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === "week") {
    const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
    return (
      <div className="grid gap-2 md:grid-cols-7">
        {days.map((d) => (
          <div key={d} onDragOver={(e) => drag && e.preventDefault()} onDrop={() => drop(d)} onClick={() => onCreate?.(d)} className={cn("min-h-40 cursor-pointer rounded-2xl border bg-surface p-2 md:min-h-96", d === t ? "border-brand" : "border-line")}>
            <div className={cn("mb-2 text-center text-xs font-bold", d === t ? "text-brand" : "text-muted")}>{formatJ(d, "weekday")}</div>
            <div className="flex flex-col gap-1">{itemsOnDay(items, d).map((i) => <Chip key={i.id} i={i} onOpen={onOpen} onDrag={setDrag} />)}</div>
          </div>
        ))}
      </div>
    );
  }

  // روز: خط زمانی ساعتی
  const its = itemsOnDay(items, cursor);
  const allDay = its.filter((i) => !i.start);
  const timed = its.filter((i) => i.start);
  const H = 52;
  const hours = Array.from({ length: 19 }, (_, i) => i + 5);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-line bg-surface p-3">
        <div className="mb-1.5 text-xs font-bold text-muted">تمام‌روز</div>
        <div className="flex flex-col gap-1" onDragOver={(e) => drag && e.preventDefault()} onDrop={() => drop(cursor)}>{allDay.length ? allDay.map((i) => <Chip key={i.id} i={i} onOpen={onOpen} onDrag={setDrag} />) : <span className="text-xs text-muted">موردی نیست</span>}</div>
      </div>
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        {hours.map((h) => (
          <div key={h} onDragOver={(e) => drag && e.preventDefault()} onDrop={() => drop(cursor, `${String(h).padStart(2, "0")}:00`)} onClick={() => onCreate?.(cursor, `${String(h).padStart(2, "0")}:00`)} className="flex cursor-pointer border-b border-line/70 last:border-0 hover:bg-brand-soft/20" style={{ height: H }}>
            <div className="w-14 shrink-0 border-l border-line pt-1 text-center text-xs text-muted">{fa(String(h).padStart(2, "0"))}:۰۰</div>
          </div>
        ))}
        {timed.map((i) => {
          const s = timeToMin(i.start!);
          const e = i.end ? timeToMin(i.end) : s + 60;
          return (
            <div key={i.id} className="absolute right-16 left-2" style={{ top: ((s - 5 * 60) / 60) * H + 1, height: Math.max(26, ((e - s) / 60) * H - 2) }}>
              <button draggable={!!i.editable} onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} onClick={() => onOpen(i)} className="h-full w-full overflow-hidden rounded-xl px-2.5 py-1 text-right text-xs font-medium" style={{ background: `color-mix(in srgb, ${i.color} 22%, var(--surface))`, color: i.color, borderRight: `4px solid ${i.color}` }}>
                <b>{i.title}</b><span className="block opacity-80">{fa(i.start)}{i.end ? ` تا ${fa(i.end)}` : ""}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export { fromJ };
