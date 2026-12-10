"use client";
import { useMemo, useState } from "react";
import { DatePicker } from "./form";
import { RANGE_KEYS, RANGE_LABELS, resolveRange, type DateRange, type RangeKey } from "../lib/ranges";

export interface RangeSel {
  key: RangeKey;
  from?: string;
  to?: string;
}

export function RangePicker({ value, onChange, keys = RANGE_KEYS, className }: { value: RangeSel; onChange: (v: RangeSel) => void; keys?: RangeKey[]; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className ?? ""}`}>
      <select className="inp !w-auto" value={value.key} onChange={(e) => onChange({ ...value, key: e.target.value as RangeKey })} aria-label="بازه زمانی">
        {keys.map((k) => <option key={k} value={k}>{RANGE_LABELS[k]}</option>)}
      </select>
      {value.key === "custom" && (
        <>
          <div className="w-40"><DatePicker value={value.from} onChange={(d) => onChange({ ...value, from: d })} placeholder="از تاریخ" /></div>
          <div className="w-40"><DatePicker value={value.to} onChange={(d) => onChange({ ...value, to: d })} placeholder="تا تاریخ" /></div>
        </>
      )}
    </div>
  );
}

export function useRange(initial: RangeKey = "last30"): [RangeSel, (v: RangeSel) => void, DateRange] {
  const [sel, setSel] = useState<RangeSel>({ key: initial });
  const range = useMemo(() => resolveRange(sel.key, sel), [sel]);
  return [sel, setSel, range];
}
