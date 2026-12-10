"use client";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, LayoutGrid, Maximize2, Pencil, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import { useCol, usePref } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import type { Rec, WidgetCfg } from "@/core/db/types";
import { METRICS, MODULE_TITLES } from "@/core/metrics";
import { RANGE_LABELS, resolveRange, type DateRange, type RangeKey } from "@/core/lib/ranges";
import { cn } from "@/core/lib/utils";
import { Button, Card, Modal } from "@/core/ui/kit";
import { DataForm, type Field } from "@/core/ui/form";
import { RangePicker, useRange } from "@/core/ui/range";
import { confirmDialog, toast } from "@/core/ui/toast";
import { MetricView, VIEW_LABELS, supportsView, useMetricCtx, type ViewKind } from "./MetricWidget";

export type Size = "sm" | "md" | "lg" | "full";
export interface LayoutItem { key: string; size: Size; hidden?: boolean }
export interface BuiltinDef {
  id: string;
  title: string;
  size: Size;
  hidden?: boolean;
  metric?: { id: string; view: ViewKind };
  render?: (p: { range: DateRange; rangeKey: RangeKey }) => ReactNode;
  noRange?: boolean;
}

const SIZE_CLASS: Record<Size, string> = {
  sm: "col-span-12 sm:col-span-6 xl:col-span-3",
  md: "col-span-12 lg:col-span-6",
  lg: "col-span-12 xl:col-span-8",
  full: "col-span-12",
};
const SIZE_LABEL: Record<Size, string> = { sm: "کوچک", md: "متوسط", lg: "بزرگ", full: "تمام‌عرض" };
const NEXT: Record<Size, Size> = { sm: "md", md: "lg", lg: "full", full: "sm" };

export function resolveLayout(builtins: BuiltinDef[], saved: LayoutItem[] | null, customs: Rec<WidgetCfg>[]): LayoutItem[] {
  const valid = new Set([...builtins.map((b) => "b:" + b.id), ...customs.map((c) => "c:" + c.id)]);
  const items = (saved ?? []).filter((i) => valid.has(i.key));
  const have = new Set(items.map((i) => i.key));
  for (const b of builtins) if (!have.has("b:" + b.id)) items.push({ key: "b:" + b.id, size: b.size, hidden: !!b.hidden });
  for (const c of customs) if (!have.has("c:" + c.id)) items.push({ key: "c:" + c.id, size: c.size });
  return items;
}

const widgetFields = (scope: string): Field[] => [
  { key: "title", label: "عنوان ویجت", type: "text", required: true },
  { key: "metric", label: "منبع داده و شاخص", type: "select", required: true, options: METRICS.map((m) => ({ value: m.id, label: `${MODULE_TITLES[m.module]} — ${m.title}` })) },
  { key: "view", label: "نوع نمایش", type: "select", required: true, options: (Object.keys(VIEW_LABELS) as ViewKind[]).map((v) => ({ value: v, label: VIEW_LABELS[v] })) },
  { key: "range", label: "بازه زمانی", type: "select", required: true, options: (Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => ({ value: k, label: RANGE_LABELS[k] })) },
  { key: "customFrom", label: "از تاریخ", type: "date", showIf: (v) => v.range === "custom" },
  { key: "customTo", label: "تا تاریخ", type: "date", showIf: (v) => v.range === "custom" },
  { key: "size", label: "اندازه", type: "select", required: true, options: (Object.keys(SIZE_LABEL) as Size[]).map((s) => ({ value: s, label: SIZE_LABEL[s] })) },
  { key: "scope", label: "", type: "text", showIf: () => false, default: scope },
];

export function DashboardGrid({ scope, builtins, defaultRange = "last30", title }: { scope: string; builtins: BuiltinDef[]; defaultRange?: RangeKey; title?: string }) {
  const [sel, setSel, range] = useRange(defaultRange);
  const ctx = useMetricCtx(range);
  const [saved, setSaved] = usePref<LayoutItem[] | null>(`dash:${scope}`, null);
  const allCustom = useCol("widgets");
  const customs = useMemo(() => allCustom.filter((w) => w.scope === scope), [allCustom, scope]);
  const resolved = useMemo(() => resolveLayout(builtins, saved, customs), [builtins, saved, customs]);
  const [draft, setDraft] = useState<LayoutItem[] | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [builder, setBuilder] = useState<{ w?: Rec<WidgetCfg> } | null>(null);
  const edit = draft !== null;
  const items = draft ?? resolved;
  // در حالت ویرایش، ویجت‌های سفارشی جدید/حذف‌شده را با پیش‌نویس همگام نگه می‌داریم
  const mut = (f: (l: LayoutItem[]) => LayoutItem[]) => setDraft((d) => f(d ?? resolved));

  const move = (key: string, dir: -1 | 1) => mut((l) => { const i = l.findIndex((x) => x.key === key); const j = i + dir; if (i < 0 || j < 0 || j >= l.length) return l; const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    mut((l) => { const from = l.find((x) => x.key === drag)!; const rest = l.filter((x) => x.key !== drag); const at = rest.findIndex((x) => x.key === target); rest.splice(at, 0, from); return rest; });
    setDrag(null);
  };
  const upd = (key: string, patch: Partial<LayoutItem>) => mut((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function saveLayout() {
    await setSaved(draft);
    setDraft(null);
    toast.success("چیدمان ذخیره شد");
  }
  async function reset() {
    if (!(await confirmDialog("چیدمان به حالت پیش‌فرض برگردد؟ (ویجت‌های سفارشی حذف نمی‌شوند)", false))) return;
    await setSaved(null);
    setDraft(null);
    toast.success("چیدمان پیش‌فرض بازگردانده شد");
  }
  async function dup(w: Rec<WidgetCfg>) {
    const { id, createdAt, updatedAt, deviceId, version, remoteRev, dirty, deleted, conflict, ...cfg } = w; // eslint-disable-line @typescript-eslint/no-unused-vars
    const n = await store.create("widgets", { ...cfg, title: w.title + " (کپی)" });
    mut((l) => { const i = l.findIndex((x) => x.key === "c:" + w.id); const c = [...l]; c.splice(i + 1, 0, { key: "c:" + n.id, size: w.size }); return c; });
    toast.success("ویجت تکثیر شد");
  }
  async function delW(w: Rec<WidgetCfg>) {
    if (!(await confirmDialog(`ویجت «${w.title}» حذف شود؟`))) return;
    await store.remove("widgets", w.id);
    mut((l) => l.filter((x) => x.key !== "c:" + w.id));
  }
  async function saveWidget(v: Record<string, unknown>) {
    const cfg = { ...(v as unknown as WidgetCfg), scope };
    if (!supportsView(cfg.metric, cfg.view)) throw new Error("این شاخص از نوع نمایش انتخاب‌شده پشتیبانی نمی‌کند؛ نوع دیگری را انتخاب کنید.");
    if (builder?.w) await store.update("widgets", builder.w.id, cfg);
    else {
      const n = await store.create("widgets", cfg);
      mut((l) => [...l, { key: "c:" + n.id, size: cfg.size }]);
    }
    setBuilder(null);
    toast.success("ویجت ذخیره شد");
  }

  const renderItem = (it: LayoutItem) => {
    if (it.key.startsWith("b:")) {
      const b = builtins.find((x) => "b:" + x.id === it.key)!;
      const body = b.metric ? <MetricView metricId={b.metric.id} view={b.metric.view} rangeKey={sel.key} range={range} ctx={ctx} /> : b.render?.({ range, rangeKey: sel.key });
      return { title: b.title, body, custom: undefined };
    }
    const w = customs.find((x) => "c:" + x.id === it.key)!;
    const r = w.range === sel.key && false ? range : resolveRange(w.range, { from: w.customFrom, to: w.customTo });
    return { title: w.title, body: <MetricView metricId={w.metric} view={w.view} rangeKey={w.range} range={r} ctx={ctx} />, custom: w, rangeLabel: RANGE_LABELS[w.range] };
  };

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        {title && <h2 className="ml-auto text-base font-bold">{title}</h2>}
        <RangePicker value={sel} onChange={setSel} />
        <div className="mr-auto flex flex-wrap items-center gap-2">
          {edit ? (
            <>
              <Button variant="soft" size="sm" onClick={() => setBuilder({})}><Plus className="size-4" />ویجت سفارشی</Button>
              <Button variant="outline" size="sm" onClick={reset}><RotateCcw className="size-4" />پیش‌فرض</Button>
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)}><X className="size-4" />انصراف</Button>
              <Button size="sm" onClick={saveLayout}><Save className="size-4" />ذخیره چیدمان</Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setDraft(resolved)}><LayoutGrid className="size-4" />شخصی‌سازی</Button>
          )}
        </div>
      </div>
      {edit && <p className="mb-3 rounded-xl bg-brand-soft px-3 py-2 text-xs text-brand">حالت شخصی‌سازی: کارت‌ها را بکشید و رها کنید (یا از فلش‌ها استفاده کنید)، اندازه را تغییر دهید، مخفی/نمایش کنید و در پایان «ذخیره چیدمان» را بزنید.</p>}
      <div className="grid grid-cols-12 gap-4">
        {items.filter((i) => edit || !i.hidden).map((it, idx) => {
          const r = renderItem(it);
          return (
            <div key={it.key} className={cn(SIZE_CLASS[it.size], "anim-in min-w-0", edit && "relative")} style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }} draggable={edit} onDragStart={() => setDrag(it.key)} onDragOver={(e) => edit && e.preventDefault()} onDrop={() => drop(it.key)}>
              <Card title={r.title} className={cn("h-full", edit && "ring-2 ring-dashed ring-brand/40", it.hidden && "opacity-50")} action={r.custom ? <span className="text-xs text-muted">{r.rangeLabel}</span> : undefined}>
                {r.body}
              </Card>
              {edit && (
                <div className="absolute inset-x-2 -top-3 z-10 flex items-center justify-between gap-1 rounded-xl border border-line bg-surface px-1.5 py-1 shadow-lg">
                  <GripVertical className="size-5 cursor-grab text-muted" />
                  <div className="flex items-center gap-0.5">
                    <button className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" onClick={() => move(it.key, -1)} aria-label="بالاتر"><ArrowUp className="size-4" /></button>
                    <button className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" onClick={() => move(it.key, 1)} aria-label="پایین‌تر"><ArrowDown className="size-4" /></button>
                    <button className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs hover:bg-surface-2" onClick={() => upd(it.key, { size: NEXT[it.size] })}><Maximize2 className="size-3.5" />{SIZE_LABEL[it.size]}</button>
                    <button className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" onClick={() => upd(it.key, { hidden: !it.hidden })} aria-label="نمایش/مخفی">{it.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
                    {r.custom && (
                      <>
                        <button className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" onClick={() => setBuilder({ w: r.custom })} aria-label="ویرایش"><Pencil className="size-4" /></button>
                        <button className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" onClick={() => dup(r.custom!)} aria-label="تکثیر"><Copy className="size-4" /></button>
                        <button className="grid size-8 place-items-center rounded-lg text-bad hover:bg-bad/10" onClick={() => delW(r.custom!)} aria-label="حذف"><Trash2 className="size-4" /></button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Modal open={!!builder} onClose={() => setBuilder(null)} title={builder?.w ? "ویرایش ویجت" : "ساخت ویجت سفارشی"}>
        {builder && <DataForm fields={widgetFields(scope)} initial={builder.w ?? { view: "kpi", range: "last30", size: "sm", metric: "tasks.completed" }} onSubmit={saveWidget} onCancel={() => setBuilder(null)} />}
      </Modal>
    </div>
  );
}
