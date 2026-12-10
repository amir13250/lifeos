"use client";
import Link from "next/link";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "../lib/utils";
import { fa, fmtPct } from "../lib/fa";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "soft" | "ghost" | "outline" | "danger";
  size?: "sm" | "md" | "icon";
  loading?: boolean;
};
const VARIANTS = {
  primary: "bg-brand text-white shadow-sm shadow-brand/30 hover:brightness-110",
  soft: "bg-brand-soft text-brand hover:brightness-95",
  ghost: "text-ink hover:bg-surface-2",
  outline: "border border-line text-ink hover:bg-surface-2",
  danger: "bg-bad/10 text-bad hover:bg-bad/20",
};
export function Button({ variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...p }: BtnProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap",
        size === "md" && "min-h-11 px-4 text-sm",
        size === "sm" && "min-h-9 px-3 text-xs",
        size === "icon" && "size-10 shrink-0",
        VARIANTS[variant],
        className,
      )}
      {...p}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ title, action, children, className, pad = true, icon }: { title?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; pad?: boolean; icon?: ReactNode }) {
  return (
    <section className={cn("card min-w-0", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <h3 className="flex items-center gap-2 text-[15px] font-bold">{icon}{title}</h3>
          {action}
        </header>
      )}
      <div className={cn(pad && "p-4 sm:p-5", title && pad && "pt-3 sm:pt-3")}>{children}</div>
    </section>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[80] flex items-end justify-center md:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn("anim-sheet anim-pop relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-2xl md:rounded-3xl", wide ? "md:max-w-3xl" : "md:max-w-lg")}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-xl hover:bg-surface-2" aria-label="بستن"><X className="size-5" /></button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-5">{children}</div>
        {footer && <div className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

const TONES = { neutral: "bg-surface-2 text-muted", brand: "bg-brand-soft text-brand", good: "bg-good/15 text-good", warn: "bg-warn/15 text-warn", bad: "bg-bad/15 text-bad", info: "bg-info/15 text-info" };
export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

export function Progress({ value, color = "var(--brand)", className, height = 8 }: { value: number; color?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-surface-2", className)} style={{ height }} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      {icon && <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">{icon}</div>}
      <div className="font-bold">{title}</div>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function DeltaBadge({ value, inverse, suffix = "٪" }: { value: number | null; inverse?: boolean; suffix?: string }) {
  if (value == null) return <Badge>—</Badge>;
  const up = value > 0.0001;
  const down = value < -0.0001;
  const good = inverse ? down : up;
  const bad = inverse ? up : down;
  return (
    <Badge tone={good ? "good" : bad ? "bad" : "neutral"}>
      <span dir="ltr">{up ? "▲" : down ? "▼" : "•"} {fa(Math.abs(Math.round(value * 10) / 10))}{suffix}</span>
    </Badge>
  );
}

export function Stat({ label, value, sub, icon, color = "var(--brand)", delta, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: ReactNode; color?: string; delta?: ReactNode; className?: string }) {
  return (
    <div className={cn("card flex min-w-0 items-start gap-3 p-4", className)}>
      {icon && <div className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs text-muted">{label}</div>
        <div className="mt-0.5 truncate text-xl font-extrabold tracking-tight">{value}</div>
        {(sub || delta) && <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">{delta}{sub}</div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn("hide-scroll inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cn("min-h-9 whitespace-nowrap rounded-xl px-3.5 text-sm font-medium transition", value === o.value ? "bg-surface text-brand shadow-sm" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function LinkTabs({ tabs, color = "var(--brand)" }: { tabs: { href: string; label: string; active: boolean }[]; color?: string }) {
  return (
    <nav className="no-print hide-scroll -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="زیرمنو">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={cn("min-h-10 shrink-0 rounded-xl px-4 py-2 text-sm font-medium transition", t.active ? "text-white shadow-md" : "bg-surface text-muted ring-1 ring-line hover:text-ink")} style={t.active ? { background: color } : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function PageHeader({ title, subtitle, actions, icon, color }: { title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode; color?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon && <div className="grid size-12 place-items-center rounded-2xl text-white shadow-lg" style={{ background: color ?? "var(--brand)" }}>{icon}</div>}
        <div>
          <h1 className="text-xl font-extrabold sm:text-2xl">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-surface-2", className)} />;
}

export function Ring({ value, size = 96, stroke = 10, color = "var(--brand)", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children ?? <span className="text-lg font-extrabold">{fmtPct(v)}</span>}</div>
    </div>
  );
}
