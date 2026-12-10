"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button, Empty, Modal } from "./kit";
import { DataForm, type Field } from "./form";
import { confirmDialog, toast } from "./toast";
import { useCol } from "../db/hooks";
import { store } from "../db/store";
import type { ColName, Entities, Rec } from "../db/types";
import { normalizeSearch } from "../lib/fa";

export interface Column<T> {
  header: string;
  render: (r: T) => ReactNode;
  className?: string;
  primary?: boolean;
  mobileHide?: boolean;
}
export interface FilterDef<T> {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  match: (r: T, v: string) => boolean;
}

export interface CrudProps<K extends ColName> {
  col: K;
  fields: Field[];
  columns: Column<Rec<Entities[K]>>[];
  title?: string;
  addLabel?: string;
  noun?: string;
  defaults?: () => Record<string, unknown>;
  fixed?: Record<string, unknown>;
  filter?: (r: Rec<Entities[K]>) => boolean;
  filters?: FilterDef<Rec<Entities[K]>>[];
  sort?: (a: Rec<Entities[K]>, b: Rec<Entities[K]>) => number;
  searchText?: (r: Rec<Entities[K]>) => string;
  rowActions?: (r: Rec<Entities[K]>) => ReactNode;
  beforeSave?: (values: Record<string, unknown>, existing?: Rec<Entities[K]>) => Record<string, unknown> | Promise<Record<string, unknown>>;
  afterSave?: (rec: Rec<Entities[K]>, isNew: boolean) => void | Promise<void>;
  validate?: (v: Record<string, unknown>) => Record<string, string | undefined> | void;
  cascade?: [ColName, string][];
  canDelete?: (r: Rec<Entities[K]>) => string | null;
  emptyTitle?: string;
  emptyText?: string;
  toolbar?: ReactNode;
  hideAdd?: boolean;
  onRowClick?: (r: Rec<Entities[K]>) => void;
  pageSize?: number;
  readOnly?: boolean;
  prepare?: (r: Rec<Entities[K]>) => object;
}

export function CrudView<K extends ColName>(p: CrudProps<K>) {
  const all = useCol(p.col);
  const [q, setQ] = useState("");
  const [fv, setFv] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Rec<Entities[K]> | "new" | null>(null);
  const [limit, setLimit] = useState(p.pageSize ?? 60);

  const rows = useMemo(() => {
    let r = all as Rec<Entities[K]>[];
    if (p.filter) r = r.filter(p.filter);
    for (const f of p.filters ?? []) if (fv[f.key]) r = r.filter((x) => f.match(x, fv[f.key]));
    if (q.trim() && p.searchText) {
      const n = normalizeSearch(q.trim());
      r = r.filter((x) => normalizeSearch(p.searchText!(x)).includes(n));
    }
    return p.sort ? [...r].sort(p.sort) : r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, q, fv, p.filter, p.sort]);

  async function save(values: Record<string, unknown>) {
    let v = { ...values, ...(p.fixed ?? {}) };
    const existing = editing && editing !== "new" ? editing : undefined;
    if (p.beforeSave) v = await p.beforeSave(v, existing);
    let rec: Rec<Entities[K]>;
    if (existing) rec = (await store.update(p.col, existing.id, v as Partial<Entities[K]>)) as Rec<Entities[K]>;
    else rec = (await store.create(p.col, v as unknown as Entities[K])) as Rec<Entities[K]>;
    await p.afterSave?.(rec, !existing);
    setEditing(null);
    toast.success("ذخیره شد");
  }
  async function del(r: Rec<Entities[K]>) {
    const block = p.canDelete?.(r);
    if (block) return toast.error(block);
    if (!(await confirmDialog(`این ${p.noun ?? "مورد"} حذف شود؟${p.cascade?.length ? " موارد وابسته نیز حذف می‌شوند." : ""}`))) return;
    try {
      for (const [c, fk] of p.cascade ?? []) for (const ch of store.col(c)) if ((ch as unknown as Record<string, unknown>)[fk] === r.id) await store.remove(c, ch.id);
      await store.remove(p.col, r.id);
      toast.success("حذف شد");
    } catch {
      toast.error("حذف ناموفق بود");
    }
  }

  const shown = rows.slice(0, limit);
  const initial = editing === "new" ? { ...(p.defaults?.() ?? {}), ...(p.fixed ?? {}) } : (editing ? (p.prepare ? p.prepare(editing as Rec<Entities[K]>) : editing) : undefined);
  const actions = (r: Rec<Entities[K]>) =>
    p.readOnly ? null : (
      <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        {p.rowActions?.(r)}
        <Button variant="ghost" size="icon" className="!size-9" onClick={() => setEditing(r)} aria-label="ویرایش"><Pencil className="size-4" /></Button>
        <Button variant="ghost" size="icon" className="!size-9 text-bad" onClick={() => del(r)} aria-label="حذف"><Trash2 className="size-4" /></Button>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {p.title && <h2 className="ml-auto text-base font-bold">{p.title}</h2>}
        {p.searchText && (
          <div className="relative min-w-40 flex-1 sm:max-w-64">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input className="inp !pr-9" placeholder="جستجو…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        {p.filters?.map((f) => (
          <select key={f.key} className="inp !w-auto" value={fv[f.key] ?? ""} onChange={(e) => setFv({ ...fv, [f.key]: e.target.value })} aria-label={f.label}>
            <option value="">{f.label}: همه</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
        <div className="mr-auto flex items-center gap-2">
          {p.toolbar}
          {!p.hideAdd && !p.readOnly && <Button onClick={() => setEditing("new")}><Plus className="size-4" />{p.addLabel ?? "افزودن"}</Button>}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card"><Empty title={p.emptyTitle ?? "هنوز موردی ثبت نشده"} text={p.emptyText ?? (q ? "نتیجه‌ای برای جستجوی شما پیدا نشد." : "برای شروع، اولین مورد را اضافه کنید.")} action={!p.hideAdd && !p.readOnly && !q ? <Button onClick={() => setEditing("new")}><Plus className="size-4" />{p.addLabel ?? "افزودن"}</Button> : undefined} /></div>
      ) : (
        <>
          {/* دسکتاپ و تبلت: جدول */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  {p.columns.map((c) => <th key={c.header} className="whitespace-nowrap px-4 py-3 text-right font-medium">{c.header}</th>)}
                  {!p.readOnly && <th className="w-28" />}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} onClick={p.onRowClick ? () => p.onRowClick!(r) : undefined} className={`border-b border-line/60 last:border-0 hover:bg-surface-2/60 ${p.onRowClick ? "cursor-pointer" : ""}`}>
                    {p.columns.map((c) => <td key={c.header} className={`px-4 py-3 align-middle ${c.className ?? ""}`}>{c.render(r)}</td>)}
                    {!p.readOnly && <td className="px-2">{actions(r)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* موبایل: کارت */}
          <div className="flex flex-col gap-2.5 md:hidden">
            {shown.map((r) => {
              const prim = p.columns.find((c) => c.primary) ?? p.columns[0];
              return (
                <div key={r.id} onClick={p.onRowClick ? () => p.onRowClick!(r) : undefined} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-bold">{prim.render(r)}</div>
                    {actions(r)}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                    {p.columns.filter((c) => c !== prim && !c.mobileHide).map((c) => (
                      <div key={c.header} className="min-w-0">
                        <dt className="text-xs text-muted">{c.header}</dt>
                        <dd className="truncate">{c.render(r)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              );
            })}
          </div>
          {rows.length > limit && <Button variant="outline" onClick={() => setLimit(limit + 60)}>نمایش بیشتر ({rows.length - limit} مورد دیگر)</Button>}
        </>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? p.addLabel ?? "افزودن" : "ویرایش"}>
        {editing && <DataForm fields={p.fields} initial={initial} onSubmit={save} onCancel={() => setEditing(null)} validate={p.validate} />}
      </Modal>
    </div>
  );
}
