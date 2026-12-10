"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { store } from "@/core/db/store";
import { mergePrefs, useCol, useData } from "@/core/db/hooks";
import type { AppPrefs } from "@/core/db/types";
import { setPersianDigits } from "@/core/lib/fa";
import { getFirebaseConfig, onAuth, type FbUser } from "@/core/sync/firebase";
import { persistAchievements } from "@/core/achievements";
import { ToastHost } from "@/core/ui/toast";
import { allRoutes } from "./nav";

interface AppCtx {
  ready: boolean;
  theme: "light" | "dark";
  setTheme: (t: "light" | "dark") => void;
  prefs: AppPrefs;
  online: boolean;
  user: FbUser | null;
  authReady: boolean;
  fbConfigured: boolean;
  updateAvailable: boolean;
  applyUpdate: () => void;
}
const Ctx = createContext<AppCtx | null>(null);
export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppProviders missing");
  return c;
}

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

function Inner({ children, ready }: { children: ReactNode; ready: boolean }) {
  const prefsRows = useCol("prefs");
  const prefs = useMemo(() => mergePrefs(prefsRows), [prefsRows]);
  setPersianDigits(prefs.persianDigits);
  const online = useOnline();
  const [theme, setThemeState] = useState<"light" | "dark">("light");
  const [user, setUser] = useState<FbUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [fbConfigured, setFbConfigured] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const data = useData();

  useEffect(() => {
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);
  const setTheme = useCallback((t: "light" | "dark") => {
    document.documentElement.classList.toggle("dark", t === "dark");
    localStorage.setItem("lifeos.theme", t);
    setThemeState(t);
  }, []);

  // احراز هویت (فقط وضعیت نشست؛ هیچ انتقال دادهٔ خودکاری انجام نمی‌شود)
  useEffect(() => {
    const cfg = getFirebaseConfig();
    setFbConfigured(!!cfg);
    if (!cfg) { setAuthReady(true); return; }
    let off: (() => void) | undefined;
    let dead = false;
    onAuth((u) => { setUser(u); setAuthReady(true); }).then((u) => (dead ? u() : (off = u))).catch(() => setAuthReady(true));
    return () => { dead = true; off?.(); };
  }, []);

  // Service Worker و به‌روزرسانی کنترل‌شده
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    let cancelled = false;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (cancelled) return;
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) setWaiting(w);
        });
      });
      navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "CACHE_URLS", urls: allRoutes() }));
      reg.update().catch(() => {});
    }).catch(() => {});
    let reloaded = false;
    const onCtl = () => { if (!reloaded && sessionStorage.getItem("lifeos.updating")) { reloaded = true; sessionStorage.removeItem("lifeos.updating"); location.reload(); } };
    navigator.serviceWorker.addEventListener("controllerchange", onCtl);
    return () => { cancelled = true; navigator.serviceWorker.removeEventListener("controllerchange", onCtl); };
  }, []);
  const applyUpdate = useCallback(() => {
    sessionStorage.setItem("lifeos.updating", "1");
    waiting?.postMessage({ type: "SKIP_WAITING" });
  }, [waiting]);

  // ثبت دستاوردهای تازه (فقط محلی)
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => { persistAchievements(data).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [ready, data]);

  const value: AppCtx = { ready, theme, setTheme, prefs, online, user, authReady, fbConfigured, updateAvailable: !!waiting, applyUpdate };
  return (
    <Ctx.Provider value={value}>
      <div key={prefs.persianDigits ? "fa" : "en"} className="contents">{children}</div>
      <ToastHost />
    </Ctx.Provider>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    store.init().then(() => setReady(true)).catch((e) => setError(e instanceof Error ? e.message : "خطای ناشناخته"));
  }, []);
  if (error)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="card max-w-md p-6 text-center">
          <h1 className="mb-2 text-lg font-bold">ذخیره‌سازی محلی در دسترس نیست</h1>
          <p className="text-sm text-muted">LifeOS برای کار آفلاین به IndexedDB نیاز دارد. حالت ناشناس مرورگر را خاموش کنید یا مرورگر دیگری امتحان کنید.</p>
          <p className="mt-2 text-xs text-bad" dir="ltr">{error}</p>
        </div>
      </div>
    );
  return <Inner ready={ready}>{children}</Inner>;
}
