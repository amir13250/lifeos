"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ImagePlus, Paperclip, X } from "lucide-react";
import { Button, Modal } from "./kit";
import { toast } from "./toast";
import { useCol } from "../db/hooks";
import type { ColName } from "../db/types";
import { fa, parseNum, toEn } from "../lib/fa";
import { JMONTHS, WEEKDAYS, WEEKDAYS_SHORT, formatJ, fromJ, jMonthLen, jParts, today, weekdayIndex } from "../lib/jalali";
import { cn, readFileAsDataUrl } from "../lib/utils";

export type Opt = { value: string; label: string };
export type FieldType = "text" | "textarea" | "number" | "select" | "date" | "time" | "color" | "bool" | "tags" | "image" | "file" | "ref" | "emoji" | "url" | "weekdays";
export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: Opt[] | ((v: Record<string, unknown>) => Opt[]);
  ref?: { col: ColName; label: (r: never) => string; filter?: (r: never) => boolean };
  placeholder?: string;
  showIf?: (v: Record<string, unknown>) => boolean;
  min?: number;
  max?: number;
  full?: boolean;
  suffix?: string;
  help?: string;
  default?: unknown;
}

export const COLORS = ["#6d5efc", "#14b57e", "#ef4468", "#f5a524", "#2f9bff", "#e056c1", "#0ea5a4", "#8b5cf6", "#f97316", "#64748b"];
export const EMOJIS = ["✅", "💧", "🏃", "📖", "🧘", "💪", "🥗", "😴", "🚭", "💊", "✍️", "🎯", "🧠", "🎸", "🧹", "🌱", "☀️", "🚶", "🏊", "🚴", "📵", "🙏", "💰", "🎨"];

export function Field({ label, error, children, help, className, required }: { label?: string; error?: string; children: ReactNode; help?: string; className?: string; required?: boolean }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && <span className="text-[13px] font-medium text-muted">{label}{required && <span className="text-bad"> *</span>}</span>}
      {children}
      {help && !error && <span className="text-xs text-muted">{help}</span>}
      {error && <span className="text-xs text-bad">{error}</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, placeholder, suffix, className }: { value: number | undefined | null; onChange: (v: number | undefined) => void; placeholder?: string; suffix?: string; className?: string }) {
  const [txt, setTxt] = useState(value == null ? "" : String(value));
  useEffect(() => {
    if ((parseNum(txt) ?? undefined) !== (value ?? undefined)) setTxt(value == null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="relative">
      <input
        className={cn("inp text-right", suffix && "pl-14", className)}
        inputMode="decimal"
        placeholder={placeholder}
        value={fa(txt)}
        dir="ltr"
        onChange={(e) => {
          const t = toEn(e.target.value).replace(/٫/g, ".").replace(/[^0-9.\-]/g, "");
          setTxt(t);
          onChange(parseNum(t) ?? undefined);
        }}
      />
      {suffix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
    </div>
  );
}

export function DatePicker({ value, onChange, clearable, placeholder = "انتخاب تاریخ" }: { value?: string | null; onChange: (v: string | undefined) => void; clearable?: boolean; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const base = jParts(value || today());
  const [view, setView] = useState({ y: base.jy, m: base.jm });
  const t = today();
  const openIt = () => {
    const p = jParts(value || today());
    setView({ y: p.jy, m: p.jm });
    setOpen(true);
  };
  const shift = (d: number) => setView((v) => { const n = v.y * 12 + v.m - 1 + d; return { y: Math.floor(n / 12), m: (n % 12) + 1 }; });
  const len = jMonthLen(view.y, view.m);
  const lead = weekdayIndex(fromJ(view.y, view.m, 1));
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)];
  const years = Array.from({ length: 90 }, (_, i) => base.jy - 70 + i);
  const cur = jParts(t).jy;
  if (!years.includes(view.y)) years.push(view.y);
  if (!years.includes(cur)) years.push(cur);
  years.sort((a, b) => a - b);
  return (
    <>
      <button type="button" onClick={openIt} className="inp flex items-center justify-between gap-2 text-right">
        <span className={cn(!value && "text-muted opacity-70")}>{value ? formatJ(value) : placeholder}</span>
        <CalendarDays className="size-4 text-muted" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="انتخاب تاریخ">
        <div className="mx-auto max-w-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label="ماه قبل"><ChevronRight className="size-5" /></Button>
            <div className="flex flex-1 gap-2">
              <select className="inp" value={view.m} onChange={(e) => setView({ ...view, m: +e.target.value })}>{JMONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
              <select className="inp" value={view.y} onChange={(e) => setView({ ...view, y: +e.target.value })}>{years.map((y) => <option key={y} value={y}>{fa(y)}</option>)}</select>
            </div>
            <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="ماه بعد"><ChevronLeft className="size-5" /></Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">{WEEKDAYS_SHORT.map((w) => <div key={w} className="py-1">{w}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const iso = fromJ(view.y, view.m, d);
              const sel = iso === value;
              return (
                <button key={i} type="button" onClick={() => { onChange(iso); setOpen(false); }} className={cn("aspect-square rounded-xl text-sm transition hover:bg-brand-soft", sel && "bg-brand font-bold text-white hover:bg-brand", !sel && iso === t && "ring-2 ring-brand/60", !sel && weekdayIndex(iso) === 6 && "text-bad")}>
                  {fa(d)}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex justify-between">
            <Button variant="soft" size="sm" onClick={() => { onChange(t); setOpen(false); }}>امروز</Button>
            {clearable && value && <Button variant="ghost" size="sm" onClick={() => { onChange(undefined); setOpen(false); }}>پاک کردن</Button>}
          </div>
        </div>
      </Modal>
    </>
  );
}

export function TagsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState("");
  const add = () => {
    const x = t.trim();
    if (x && !value.includes(x)) onChange([...value, x]);
    setT("");
  };
  return (
    <div className="inp flex flex-wrap items-center gap-1.5 !py-1.5">
      {value.map((x) => (
        <span key={x} className="flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand">
          {x}
          <button type="button" onClick={() => onChange(value.filter((y) => y !== x))} aria-label="حذف"><X className="size-3" /></button>
        </span>
      ))}
      <input className="min-w-24 flex-1 bg-transparent py-1 outline-none" value={t} placeholder="برچسب + Enter" onChange={(e) => setT(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />
    </div>
  );
}

export function FilePick({ value, onChange, image, name, onName }: { value?: string; onChange: (v: string | undefined) => void; image?: boolean; name?: string; onName?: (n: string | undefined) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    try {
      const url = await readFileAsDataUrl(f);
      if (url.length > 750_000) return toast.error("حجم فایل زیاد است (حداکثر حدود ۵۰۰ کیلوبایت برای ذخیره و همگام‌سازی)");
      onChange(url);
      onName?.(f.name);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "خطا در خواندن فایل");
    }
  };
  return (
    <div className="flex items-center gap-3">
      {value && image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={value} alt="" className="size-16 rounded-xl object-cover" />}
      {value && !image && <span className="max-w-40 truncate text-sm">{name || "پیوست"}</span>}
      <input ref={ref} type="file" hidden accept={image ? "image/*" : undefined} onChange={(e) => pick(e.target.files?.[0])} />
      <Button variant="outline" size="sm" onClick={() => ref.current?.click()}>{image ? <ImagePlus className="size-4" /> : <Paperclip className="size-4" />}{value ? "تغییر" : "انتخاب فایل"}</Button>
      {value && <Button variant="ghost" size="sm" onClick={() => { onChange(undefined); onName?.(undefined); }}>حذف</Button>}
    </div>
  );
}

function RefSelect({ f, value, onChange }: { f: Field; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const rows = useCol(f.ref!.col) as unknown as never[];
  const list = f.ref!.filter ? rows.filter(f.ref!.filter) : rows;
  return (
    <select className="inp" value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
      <option value="">— انتخاب کنید —</option>
      {list.map((r: { id: string }) => <option key={r.id} value={r.id}>{f.ref!.label(r as never)}</option>)}
    </select>
  );
}

export function FieldInput({ f, v, set }: { f: Field; v: Record<string, unknown>; set: (k: string, val: unknown) => void }) {
  const val = v[f.key];
  switch (f.type) {
    case "text":
    case "url":
      return <input className="inp" value={(val as string) ?? ""} placeholder={f.placeholder} dir={f.type === "url" ? "ltr" : undefined} onChange={(e) => set(f.key, e.target.value)} />;
    case "textarea":
      return <textarea className="inp" value={(val as string) ?? ""} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />;
    case "number":
      return <NumberInput value={val as number | undefined} onChange={(n) => set(f.key, n)} placeholder={f.placeholder} suffix={f.suffix} />;
    case "select": {
      const opts = typeof f.options === "function" ? f.options(v) : f.options ?? [];
      return (
        <select className="inp" value={(val as string) ?? ""} onChange={(e) => set(f.key, e.target.value || undefined)}>
          {!f.required && <option value="">—</option>}
          {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    case "date":
      return <DatePicker value={val as string} onChange={(d) => set(f.key, d)} clearable={!f.required} />;
    case "time":
      return <input type="time" dir="ltr" className="inp text-right" value={(val as string) ?? ""} onChange={(e) => set(f.key, e.target.value || undefined)} />;
    case "color":
      return (
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => set(f.key, c)} className={cn("size-8 rounded-full ring-offset-2 ring-offset-surface transition", val === c && "ring-2 ring-ink")} style={{ background: c }} />)}
        </div>
      );
    case "emoji":
      return (
        <div className="flex flex-wrap gap-1.5">
          {EMOJIS.map((c) => <button key={c} type="button" onClick={() => set(f.key, c)} className={cn("grid size-10 place-items-center rounded-xl text-lg transition hover:bg-brand-soft", val === c && "bg-brand-soft ring-2 ring-brand")}>{c}</button>)}
        </div>
      );
    case "bool":
      return (
        <button type="button" role="switch" aria-checked={!!val} onClick={() => set(f.key, !val)} className={cn("relative h-7 w-12 rounded-full transition", val ? "bg-brand" : "bg-line")}>
          <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", val ? "right-0.5" : "right-[1.375rem]")} />
        </button>
      );
    case "weekdays": {
      const cur = (val as number[]) ?? [];
      return (
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((w, i) => <button key={w} type="button" onClick={() => set(f.key, cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort())} className={cn("min-h-10 rounded-xl px-3 text-sm transition", cur.includes(i) ? "bg-brand text-white" : "bg-surface-2 text-muted")}>{w}</button>)}
        </div>
      );
    }
    case "tags":
      return <TagsInput value={(val as string[]) ?? []} onChange={(t) => set(f.key, t)} />;
    case "image":
      return <FilePick image value={val as string} onChange={(x) => set(f.key, x)} />;
    case "file":
      return <FilePick value={val as string} name={v[f.key + "Name"] as string} onChange={(x) => set(f.key, x)} onName={(n) => set(f.key + "Name", n)} />;
    case "ref":
      return <RefSelect f={f} value={val as string | undefined} onChange={(x) => set(f.key, x)} />;
  }
}

const isEmpty = (x: unknown) => x === undefined || x === null || x === "" || (Array.isArray(x) && !x.length);

export function DataForm({ fields, initial, onSubmit, onCancel, submitLabel = "ذخیره", validate, compact }: {
  fields: Field[];
  initial?: object;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  validate?: (v: Record<string, unknown>) => Record<string, string | undefined> | void;
  compact?: boolean;
}) {
  const [v, setV] = useState<Record<string, unknown>>(() => {
    const d: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.default !== undefined) d[f.key] = f.default;
      else if (f.type === "bool") d[f.key] = false;
      else if (f.type === "tags") d[f.key] = [];
    }
    return { ...d, ...(initial ?? {}) };
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string, x: unknown) => { setV((p) => ({ ...p, [k]: x })); setErr((e) => (e[k] ? { ...e, [k]: "" } : e)); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.showIf && !f.showIf(v)) { if (!(f.key in out)) out[f.key] = undefined; continue; }
      const x = v[f.key];
      if (f.required && isEmpty(x)) errs[f.key] = "این فیلد الزامی است";
      if (f.type === "number" && x != null) {
        if (f.min != null && (x as number) < f.min) errs[f.key] = `حداقل مقدار ${fa(f.min)} است`;
        if (f.max != null && (x as number) > f.max) errs[f.key] = `حداکثر مقدار ${fa(f.max)} است`;
      }
      out[f.key] = typeof x === "string" ? x.trim() : x;
      if (f.type === "file") out[f.key + "Name"] = v[f.key + "Name"];
    }
    Object.assign(errs, validate?.({ ...v, ...out }) ?? {});
    const bad = Object.entries(errs).filter(([, m]) => m);
    setErr(errs);
    if (bad.length) return;
    setBusy(true);
    try {
      await onSubmit(out);
    } catch (er) {
      toast.error(er instanceof Error ? er.message : "ذخیره‌سازی ناموفق بود");
    } finally {
      setBusy(false);
    }
  }
  const wideTypes: FieldType[] = ["weekdays", "text", "textarea", "tags", "image", "file", "color", "emoji", "url"];
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className={cn("grid grid-cols-1 gap-3.5", !compact && "sm:grid-cols-2")}>
        {fields.filter((f) => !f.showIf || f.showIf(v)).map((f) => (
          <Field key={f.key} label={f.label} required={f.required} error={err[f.key]} help={f.help} className={cn((f.full ?? wideTypes.includes(f.type)) && "sm:col-span-2")}>
            <FieldInput f={f} v={v} set={set} />
          </Field>
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <Button variant="ghost" onClick={onCancel}>انصراف</Button>}
        <Button type="submit" loading={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
