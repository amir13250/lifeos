"use client";
import { useMemo, useState, useDeferredValue } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useData } from "@/core/db/hooks";
import { search } from "@/core/search";
import { Badge, Empty } from "@/core/ui/kit";

export function SearchPanel({ onNavigate, autoFocus }: { onNavigate?: () => void; autoFocus?: boolean }) {
  const data = useData();
  const router = useRouter();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const results = useMemo(() => search(data, dq), [data, dq]);
  const go = (href: string) => {
    onNavigate?.();
    router.push(href);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute right-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input autoFocus={autoFocus} className="inp !pr-11" placeholder="جستجو در وظایف، اهداف، یادداشت‌ها، تراکنش‌ها، سلامت…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="جستجوی سراسری" />
      </div>
      {!dq.trim() ? (
        <p className="px-1 text-sm text-muted">عبارت مورد نظر را بنویسید؛ اعداد فارسی و انگلیسی و حروف عربی/فارسی یکسان جستجو می‌شوند.</p>
      ) : results.length === 0 ? (
        <Empty title="نتیجه‌ای پیدا نشد" text="عبارت دیگری را امتحان کنید." />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {results.map((r) => (
            <li key={r.module + r.id}>
              <button onClick={() => go(r.href)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-right transition hover:border-brand/50 hover:bg-brand-soft/40">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{r.title}</div>
                  {r.subtitle && <div className="truncate text-xs text-muted">{r.subtitle}</div>}
                </div>
                <Badge tone="brand">{r.module}</Badge>
                <Badge>{r.type}</Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
