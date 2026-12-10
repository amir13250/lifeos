"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ChevronsLeft, ChevronsRight, Download, Menu, Moon, RefreshCw, Search, Sun, Wifi, WifiOff, X } from "lucide-react";
import { useConflicts, useStoreRev } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import { APP_VERSION } from "@/core/version";
import { fa } from "@/core/lib/fa";
import { cn } from "@/core/lib/utils";
import { Modal, Skeleton } from "@/core/ui/kit";
import { BOTTOM_NAV, MODULES, MODULE_MAP, SIDEBAR_MODULES, tabHref } from "./nav";
import { useApp } from "./providers";
import { QuickActions } from "./QuickActions";
import { SearchPanel } from "./SearchPanel";

function Logo({ small }: { small?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid size-10 place-items-center rounded-2xl bg-gradient-to-br from-[#6d5efc] to-[#b06bff] text-lg font-black text-white shadow-lg shadow-brand/30">L</span>
      {!small && <span className="text-xl font-black tracking-tight">Life<span className="text-brand">OS</span></span>}
    </Link>
  );
}

function NavList({ collapsed, onNavigate, pathname }: { collapsed?: boolean; onNavigate?: () => void; pathname: string }) {
  const seg = pathname.split("/")[1] || "dashboard";
  return (
    <nav className="flex flex-col gap-1" aria-label="منوی اصلی">
      {SIDEBAR_MODULES.map((m) => {
        const active = m.key === seg || (m.key === "dashboard" && pathname === "/");
        return (
          <div key={m.key}>
            <Link href={m.href} onClick={onNavigate} title={m.title} className={cn("group flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium transition", active ? "text-white shadow-md" : "text-muted hover:bg-surface-2 hover:text-ink", collapsed && "justify-center px-0")} style={active ? { background: m.color } : undefined}>
              <m.icon className="size-5 shrink-0" />
              {!collapsed && <span>{m.title}</span>}
            </Link>
            {active && !collapsed && m.tabs.length > 0 && (
              <ul className="my-1 mr-5 flex flex-col gap-0.5 border-r-2 border-line pr-3">
                {m.tabs.map((t) => {
                  const href = tabHref(m, t.key);
                  const cur = pathname === href || (t.key === m.tabs[0].key && pathname === m.href);
                  return (
                    <li key={t.key}>
                      <Link href={href} onClick={onNavigate} className={cn("block rounded-lg px-2.5 py-1.5 text-[13px] transition", cur ? "bg-surface-2 font-bold text-ink" : "text-muted hover:text-ink")}>{t.title}</Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, online, theme, setTheme, updateAvailable, applyUpdate } = useApp();
  const pathname = usePathname() || "/";
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const rev = useStoreRev();
  const conflicts = useConflicts();
  const pending = useMemo(() => (ready ? store.pendingCount() : 0), [ready, rev]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setCollapsed(localStorage.getItem("lifeos.sidebar") === "1"); }, []);
  useEffect(() => { setDrawer(false); setSearchOpen(false); }, [pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const toggleCollapse = () => { setCollapsed((c) => { localStorage.setItem("lifeos.sidebar", c ? "0" : "1"); return !c; }); };

  const seg = pathname.split("/")[1] || "dashboard";
  const cur = MODULE_MAP[seg];

  return (
    <div className="flex min-h-dvh">
      {/* سایدبار دسکتاپ (سمت راست) */}
      <aside className={cn("no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-l border-line bg-surface/80 p-3 backdrop-blur transition-[width] duration-300 lg:flex", collapsed ? "w-[76px]" : "w-[272px]")}>
        <div className={cn("flex items-center px-1 py-2", collapsed ? "justify-center" : "justify-between")}>
          <Logo small={collapsed} />
        </div>
        <div className="hide-scroll mt-3 flex-1 overflow-y-auto"><NavList collapsed={collapsed} pathname={pathname} /></div>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
          {!collapsed && <span className="px-2 text-xs text-muted">نسخه {fa(APP_VERSION)}</span>}
          <button onClick={toggleCollapse} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2" aria-label="جمع‌کردن منو">{collapsed ? <ChevronsLeft className="size-5" /> : <ChevronsRight className="size-5" />}</button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-bg/85 px-3 py-2.5 backdrop-blur-md sm:px-5">
          <button onClick={() => setDrawer(true)} className="grid size-11 place-items-center rounded-xl hover:bg-surface-2 lg:hidden" aria-label="منو"><Menu className="size-6" /></button>
          <div className="lg:hidden"><Logo small /></div>
          <button onClick={() => setSearchOpen(true)} className="mr-1 flex h-11 flex-1 items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 text-sm text-muted transition hover:border-brand/40 sm:max-w-md" aria-label="جستجو">
            <Search className="size-4" /><span className="truncate">جستجو در همه‌چیز…</span><kbd className="mr-auto hidden rounded-md bg-surface-2 px-1.5 text-[11px] sm:block" dir="ltr">Ctrl K</kbd>
          </button>
          <div className="mr-auto flex items-center gap-1.5">
            {conflicts.length > 0 && <Link href="/sync" className="flex items-center gap-1 rounded-xl bg-warn/15 px-2.5 py-2 text-xs font-medium text-warn"><AlertTriangle className="size-4" />{fa(conflicts.length)} تعارض</Link>}
            <span className={cn("hidden items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium sm:flex", online ? "bg-good/12 text-good" : "bg-warn/15 text-warn")} title={online ? "متصل به اینترنت" : "حالت آفلاین؛ داده‌ها محلی ذخیره می‌شوند"}>
              {online ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}{online ? "آنلاین" : "آفلاین"}
            </span>
            {!online && <span className="sm:hidden text-warn" aria-label="آفلاین"><WifiOff className="size-5" /></span>}
            <Link href="/sync" className="relative flex h-11 items-center gap-2 rounded-2xl bg-brand px-3.5 text-sm font-medium text-white shadow-md shadow-brand/30 transition active:scale-95">
              <RefreshCw className="size-4" /><span className="hidden sm:inline">همگام‌سازی</span>
              {pending > 0 && <span className="absolute -left-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-bad px-1 text-[11px] font-bold">{fa(pending > 99 ? "99+" : pending)}</span>}
            </Link>
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="grid size-11 place-items-center rounded-xl hover:bg-surface-2" aria-label="تغییر حالت روشن/تاریک">{theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
          </div>
        </header>

        {updateAvailable && (
          <div className="no-print mx-3 mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm sm:mx-5">
            <Download className="size-5 text-brand" /><span className="flex-1">نسخهٔ جدید LifeOS آماده است. اطلاعات شما حفظ می‌شود.</span>
            <button onClick={applyUpdate} className="rounded-xl bg-brand px-3 py-1.5 text-white">به‌روزرسانی</button>
          </div>
        )}

        <main className="print-full mx-auto w-full max-w-[1480px] flex-1 px-3.5 py-5 pb-28 sm:px-6 md:pb-12 lg:px-8" style={{ ["--accent" as string]: cur?.color ?? "#6d5efc" }}>
          {ready ? children : (
            <div className="flex flex-col gap-4"><Skeleton className="h-12 w-64" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-72" /></div>
          )}
        </main>
      </div>

      {ready && <QuickActions />}

      {/* نوار پایین موبایل */}
      <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 backdrop-blur md:hidden" aria-label="ناوبری سریع">
        {BOTTOM_NAV.map((k) => {
          const m = MODULE_MAP[k];
          const active = (k === "dashboard" && pathname === "/") || (k !== "dashboard" && seg === k);
          return (
            <Link key={k} href={m.href} className={cn("flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-brand" : "text-muted")}>
              <m.icon className="size-6" />{m.title}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"><Menu className="size-6" />بیشتر</button>
      </nav>

      {/* منوی کشویی */}
      {drawer && (
        <div className="no-print fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <div className="anim-in absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col bg-surface p-3 shadow-2xl">
            <div className="flex items-center justify-between px-1 py-2"><Logo /><button onClick={() => setDrawer(false)} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="بستن"><X className="size-5" /></button></div>
            <div className="mt-2 flex-1 overflow-y-auto"><NavList pathname={pathname} onNavigate={() => setDrawer(false)} /></div>
            <div className="border-t border-line px-2 pt-3 text-xs text-muted">LifeOS نسخه {fa(APP_VERSION)}</div>
          </div>
        </div>
      )}

      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="جستجوی سراسری" wide>
        <SearchPanel autoFocus onNavigate={() => setSearchOpen(false)} />
      </Modal>
    </div>
  );
}
export { MODULES };
