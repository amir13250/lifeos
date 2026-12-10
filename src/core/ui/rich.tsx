"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bold, CalendarDays, CheckSquare, Heading2, Image as ImageIcon, Link2, Paperclip, Palette, Star, Archive, Flag, X } from "lucide-react";
import { store } from "../db/store";
import type { Note, Rec } from "../db/types";
import { formatJ, today } from "../lib/jalali";
import { readFileAsDataUrl, cn } from "../lib/utils";
import { sanitizeHtml, stripHtml } from "../lib/sanitize";
import { TagsInput } from "./form";
import { toast } from "./toast";

const TEXT_COLORS = ["#ef4468", "#f5a524", "#14b57e", "#2f9bff", "#8b5cf6", "#64748b"];

function RichEditor({ value, onChange, onAttach }: { value: string; onChange: (html: string) => void; onAttach: (name: string, dataUrl: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    if (ref.current && value !== last.current) {
      ref.current.innerHTML = sanitizeHtml(value);
      last.current = value;
    }
  }, [value]);

  const emit = useCallback(() => {
    if (!ref.current) return;
    const html = ref.current.innerHTML;
    last.current = html;
    onChange(html);
  }, [onChange]);
  const cmd = (c: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(c, false, arg);
    emit();
  };
  const insert = (html: string) => cmd("insertHTML", html);

  const btn = "grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink";
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line p-1.5">
        <button type="button" className={btn} title="تیتر" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", "H2")}><Heading2 className="size-[18px]" /></button>
        <button type="button" className={btn} title="پررنگ" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("bold")}><Bold className="size-[18px]" /></button>
        <div className="relative">
          <button type="button" className={btn} title="رنگ متن" onMouseDown={(e) => e.preventDefault()} onClick={() => setPalette(!palette)}><Palette className="size-[18px]" /></button>
          {palette && <div className="absolute right-0 top-10 z-10 flex gap-1.5 rounded-xl border border-line bg-surface p-2 shadow-xl">{TEXT_COLORS.map((c) => <button key={c} type="button" className="size-6 rounded-full" style={{ background: c }} onMouseDown={(e) => e.preventDefault()} onClick={() => { cmd("foreColor", c); setPalette(false); }} aria-label={c} />)}</div>}
        </div>
        <button type="button" className={btn} title="چک‌لیست" onMouseDown={(e) => e.preventDefault()} onClick={() => insert('<ul data-check><li data-check="false">&#8203;</li></ul>')}><CheckSquare className="size-[18px]" /></button>
        <button type="button" className={btn} title="لینک" onMouseDown={(e) => e.preventDefault()} onClick={() => { const u = prompt("نشانی لینک (https://…)"); if (u && /^(https?:|mailto:)/i.test(u)) cmd("createLink", u); else if (u) toast.error("فقط لینک http/https مجاز است"); }}><Link2 className="size-[18px]" /></button>
        <button type="button" className={btn} title="تصویر" onMouseDown={(e) => e.preventDefault()} onClick={() => imgRef.current?.click()}><ImageIcon className="size-[18px]" /></button>
        <button type="button" className={btn} title="فایل پیوست" onMouseDown={(e) => e.preventDefault()} onClick={() => fileRef.current?.click()}><Paperclip className="size-[18px]" /></button>
        <button type="button" className={btn} title="درج تاریخ امروز" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(`<span>${formatJ(today(), "full")}</span>&nbsp;`)}><CalendarDays className="size-[18px]" /></button>
      </div>
      <input ref={imgRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const url = await readFileAsDataUrl(f, 1000); if (url.length > 700_000) return toast.error("حجم تصویر زیاد است"); cmd("insertImage", url); }} />
      <input ref={fileRef} type="file" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const url = await readFileAsDataUrl(f); if (url.length > 700_000) return toast.error("حجم فایل زیاد است (حداکثر حدود ۵۰۰ کیلوبایت)"); onAttach(f.name, url); }} />
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        dir="auto"
        role="textbox"
        aria-multiline
        className="rich p-4"
        onInput={emit}
        onBlur={emit}
        onClick={(e) => {
          const li = (e.target as HTMLElement).closest("li[data-check]") as HTMLElement | null;
          if (li && e.clientX >= li.getBoundingClientRect().right - 34) { li.setAttribute("data-check", li.getAttribute("data-check") === "true" ? "false" : "true"); emit(); }
        }}
      />
    </div>
  );
}

/** ویرایشگر کامل یادداشت با ذخیره‌سازی خودکار (محلی) */
export function NoteEditor({ note, onClose }: { note: Rec<Note>; onClose: () => void }) {
  const [s, setS] = useState({ title: note.title, html: note.html, tags: note.tags, favorite: !!note.favorite, important: !!note.important, archived: !!note.archived, files: note.files ?? [], category: note.category ?? "" });
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const dirty = useRef(false);
  const latest = useRef(s);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    try {
      setState("saving");
      const v = latest.current;
      await store.update("notes", note.id, { title: v.title, html: sanitizeHtml(v.html), tags: v.tags, favorite: v.favorite, important: v.important, archived: v.archived, files: v.files, category: v.category || undefined });
      setState("saved");
    } catch {
      setState("error");
      dirty.current = true;
      toast.error("ذخیره خودکار یادداشت ناموفق بود");
    }
  }, [note.id]);
  const patch = useCallback((p: Partial<typeof s>) => {
    latest.current = { ...latest.current, ...p };
    setS(latest.current);
    dirty.current = true;
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  }, [flush]);
  useEffect(() => () => { clearTimeout(timer.current); void flush(); }, [flush]);
  useEffect(() => {
    const h = () => { void flush(); };
    window.addEventListener("pagehide", h);
    return () => window.removeEventListener("pagehide", h);
  }, [flush]);

  const close = async () => {
    clearTimeout(timer.current);
    await flush();
    const v = latest.current;
    if (!v.title.trim() && !stripHtml(v.html) && !v.files.length) await store.remove("notes", note.id);
    onClose();
  };
  const onChange = useCallback((html: string) => patch({ html }), [patch]);
  const onAttach = useCallback((name: string, dataUrl: string) => patch({ files: [...latest.current.files, { name, dataUrl }] }), [patch]);
  const tog = (k: "favorite" | "important" | "archived", Icon: typeof Star, label: string) => (
    <button type="button" onClick={() => patch({ [k]: !s[k] })} className={cn("flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs", s[k] ? "bg-brand-soft text-brand" : "bg-surface-2 text-muted")}><Icon className="size-4" />{label}</button>
  );
  return (
    <div className="flex flex-col gap-3">
      <input className="inp !text-lg !font-bold" placeholder="عنوان یادداشت" value={s.title} onChange={(e) => patch({ title: e.target.value })} />
      <RichEditor value={s.html} onChange={onChange} onAttach={onAttach} />
      {s.files.length > 0 && <ul className="flex flex-wrap gap-2">{s.files.map((f, i) => <li key={i} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5 text-sm"><a href={f.dataUrl} download={f.name} className="max-w-44 truncate text-brand">{f.name}</a><button type="button" onClick={() => patch({ files: s.files.filter((_, j) => j !== i) })} aria-label="حذف"><X className="size-4" /></button></li>)}</ul>}
      <TagsInput value={s.tags} onChange={(tags) => patch({ tags })} />
      <div className="flex flex-wrap items-center gap-2">{tog("favorite", Star, "علاقه‌مندی")}{tog("important", Flag, "مهم")}{tog("archived", Archive, "آرشیو")}
        <input className="inp !min-h-9 !w-40 !py-1 text-xs" placeholder="دسته‌بندی" value={s.category} onChange={(e) => patch({ category: e.target.value })} />
        <span className={cn("mr-auto text-xs", state === "error" ? "text-bad" : "text-muted")}>{state === "saved" ? "✓ ذخیره شد" : state === "saving" ? "در حال ذخیره…" : "خطا در ذخیره"}</span>
        <button type="button" onClick={close} className="rounded-xl bg-brand px-4 py-2 text-sm text-white">بستن</button>
      </div>
    </div>
  );
}

export function NoteView({ html }: { html: string }) {
  return <div className="note-view rich !min-h-0 text-sm" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}
