"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Circle, CloudOff, Loader2, RefreshCw, Search, Wifi, WifiOff } from "lucide-react";
import { useConflicts, useStoreRev } from "@/core/db/hooks";
import { store, type ConflictItem } from "@/core/db/store";
import { COL_LABELS } from "@/core/db/types";
import { fa } from "@/core/lib/fa";
import { formatStamp } from "@/core/lib/jalali";
import { Badge, Button, Card, Progress } from "@/core/ui/kit";
import { toast } from "@/core/ui/toast";
import { checkFirebase, createFirestoreRemote, mapAuthError } from "@/core/sync/firebase";
import { decide, diffFields, resolveConflict, runSync, type SyncProgress, type SyncResult, type SyncStage } from "@/core/sync/engine";
import { ModuleFrame } from "@/shell/ModuleFrame";
import { useApp } from "@/shell/providers";
import { AuthPanel } from "../settings/auth";

const STAGES: { key: SyncStage; label: string }[] = [
  { key: "pull", label: "دریافت اطلاعات جدید از ابر" }, { key: "check", label: "بررسی تغییرات محلی" }, { key: "merge", label: "ادغام داده‌ها" },
  { key: "push", label: "ارسال تغییرات محلی" }, { key: "conflicts", label: "بررسی تعارض‌ها" }, { key: "verify", label: "تأیید صحت داده‌ها" },
];

function show(v: unknown): string {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "string") return v.length > 90 ? v.slice(0, 90) + "…" : v;
  if (typeof v === "boolean") return v ? "بله" : "خیر";
  const s = JSON.stringify(v);
  return s.length > 90 ? s.slice(0, 90) + "…" : s;
}

function ConflictCard({ c }: { c: ConflictItem }) {
  const local = store.getRaw(c.col, c.id);
  const diffs = diffFields(local, c.remote.payload);
  const [picks, setPicks] = useState<Record<string, "local" | "remote">>({});
  const [busy, setBusy] = useState(false);
  const title = String((local as Record<string, unknown> | undefined)?.title ?? (local as Record<string, unknown> | undefined)?.name ?? c.remote.payload.title ?? c.remote.payload.name ?? c.id.slice(0, 8));
  const act = async (choice: "local" | "remote" | "merge") => {
    setBusy(true);
    try { await resolveConflict(store, c, choice, picks); toast.success("تعارض حل شد؛ نسخهٔ قبلی در اسنپ‌شات محلی نگه داشته شد"); } catch { toast.error("حل تعارض ناموفق بود"); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-warn/40 bg-warn/5 p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2"><AlertTriangle className="size-5 text-warn" /><b>{title}</b><Badge>{COL_LABELS[c.col]}</Badge><span className="text-xs text-muted">این رکورد در دو دستگاه به‌طور هم‌زمان تغییر کرده است.</span></div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-xs text-muted"><tr><th className="px-3 py-2 text-right">فیلد</th><th className="px-3 py-2 text-right">نسخهٔ این دستگاه</th><th className="px-3 py-2 text-right">نسخهٔ ابری</th><th className="px-3 py-2 text-right">انتخاب (ادغام)</th></tr></thead>
          <tbody>{diffs.map((d) => (
            <tr key={d.key} className="border-t border-line"><td className="px-3 py-2 font-mono text-xs" dir="ltr">{d.key}</td><td className="px-3 py-2">{show(d.local)}</td><td className="px-3 py-2">{show(d.remote)}</td>
              <td className="px-3 py-2"><select className="inp !min-h-8 !w-auto !py-0.5 text-xs" value={picks[d.key] ?? "remote"} onChange={(e) => setPicks({ ...picks, [d.key]: e.target.value as "local" | "remote" })}><option value="local">این دستگاه</option><option value="remote">ابر</option></select></td></tr>))}
            {diffs.length === 0 && <tr><td colSpan={4} className="px-3 py-3 text-center text-muted">تفاوت محتوایی نیست (فقط فراداده)</td></tr>}</tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" loading={busy} onClick={() => act("local")}>نگه‌داشتن نسخهٔ این دستگاه</Button><Button size="sm" variant="outline" loading={busy} onClick={() => act("remote")}>پذیرفتن نسخهٔ ابری</Button><Button size="sm" loading={busy} onClick={() => act("merge")}>ادغام با انتخاب‌های بالا</Button></div>
      <p className="mt-2 text-xs text-muted">پس از حل تعارض، برای ارسال نتیجه «همگام‌سازی» را دوباره اجرا کنید.</p>
    </div>
  );
}

export default function SyncModule() {
  const { user, online, fbConfigured, authReady } = useApp();
  const rev = useStoreRev();
  const conflicts = useConflicts();
  const [pending, setPending] = useState(0);
  const [progress, setProgress] = useState<SyncProgress>({ stage: "idle", percent: 0, message: "آمادهٔ همگام‌سازی" });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [last, setLast] = useState<SyncResult | null>(null);
  const [fbOk, setFbOk] = useState<boolean | null>(null);
  const [incoming, setIncoming] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { setPending(store.pendingCount()); }, [rev]);
  useEffect(() => { store.getMeta<SyncResult>("lastSync").then((x) => x && setLast(x)); }, [result]);

  const checkConn = useCallback(async () => {
    if (!user || !online) return setFbOk(null);
    setFbOk(await checkFirebase(user.uid));
  }, [user, online]);
  useEffect(() => { if (user && online) { checkConn(); } else setFbOk(null); }, [user, online, checkConn]);

  async function peek() {
    if (!user) return;
    try {
      const remote = await createFirestoreRemote(user.uid);
      const cursor = await store.getMeta<number>("syncCursor");
      const docs = await remote.pull(cursor == null ? null : cursor - 120000);
      setIncoming(docs.filter((d) => decide(store.getRaw(d.col, d.id), d) !== "skip").length);
    } catch (e) { toast.error(mapAuthError(e)); }
  }
  async function start() {
    if (!user) return toast.error("ابتدا وارد حساب شوید");
    if (!online) return toast.error("اینترنت متصل نیست؛ داده‌ها محلی حفظ شده‌اند");
    setRunning(true); setErr(null); setResult(null);
    setProgress({ stage: "pull", percent: 2, message: "شروع…" });
    try {
      const remote = await createFirestoreRemote(user.uid);
      const res = await runSync(store, remote, setProgress);
      setResult(res); setIncoming(null);
      if (res.failed.length || !res.verified) toast.error(`همگام‌سازی با ${fa(res.failed.length)} خطا پایان یافت`);
      else if (res.conflicts) toast.info(`همگام‌سازی انجام شد؛ ${fa(res.conflicts)} تعارض نیاز به بررسی دارد`);
      else toast.success("همگام‌سازی با موفقیت انجام شد");
    } catch (e) {
      const m = mapAuthError(e); setErr(m); setProgress({ stage: "error", percent: 0, message: "همگام‌سازی ناموفق بود" }); toast.error("خطا در همگام‌سازی: " + m);
    } finally { setRunning(false); }
  }
  const idx = STAGES.findIndex((s) => s.key === progress.stage);
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex items-center justify-between gap-3 border-b border-line/60 py-2.5 last:border-0 text-sm"><span className="text-muted">{label}</span><span className="font-medium">{children}</span></div>;
  return (
    <ModuleFrame mod="sync" hideTabs>
      <div className="mb-5 rounded-3xl bg-gradient-to-l from-brand to-[#b06bff] p-6 text-white shadow-xl shadow-brand/25">
        <h2 className="text-2xl font-black">همگام‌سازی</h2>
        <p className="mt-1 text-sm text-white/85">ادغام اطلاعات دستگاه‌ها با یک دکمه، به‌صورت دستی و دوطرفه. هیچ داده‌ای بدون اقدام شما به ابر ارسال نمی‌شود.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="وضعیت" className="lg:col-span-1">
          <Row label="اینترنت"><span className={online ? "text-good" : "text-warn"}>{online ? <Wifi className="ml-1 inline size-4" /> : <WifiOff className="ml-1 inline size-4" />}{online ? "متصل" : "قطع"}</span></Row>
          <Row label="Firebase">{!fbConfigured ? <Badge tone="warn">پیکربندی نشده</Badge> : fbOk == null ? <span className="text-muted">{user ? "نامشخص" : "نیاز به ورود"}</span> : fbOk ? <Badge tone="good">متصل</Badge> : <Badge tone="bad">در دسترس نیست</Badge>}</Row>
          <Row label="حساب متصل"><span dir="ltr">{user?.email ?? "—"}</span></Row>
          <Row label="تغییرات محلی ارسال‌نشده"><Badge tone={pending ? "warn" : "good"}>{fa(pending)}</Badge></Row>
          <Row label="تغییرات دریافتی">{incoming == null ? <button onClick={peek} disabled={!user || !online} className="flex items-center gap-1 text-xs text-brand disabled:opacity-40"><Search className="size-3.5" />بررسی</button> : <Badge tone="info">{fa(incoming)}</Badge>}</Row>
          <Row label="تعارض‌های باز"><Badge tone={conflicts.length ? "bad" : "good"}>{fa(conflicts.length)}</Badge></Row>
          <Row label="آخرین همگام‌سازی">{formatStamp(last?.finishedAt)}</Row>
        </Card>
        <Card title="عملیات" className="lg:col-span-2">
          {!fbConfigured || (authReady && !user) ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm text-warn"><CloudOff className="size-5" />{!fbConfigured ? "ابتدا Firebase را پیکربندی کنید." : "برای همگام‌سازی وارد حساب شوید."}</div>
              {!fbConfigured ? <Link href="/settings/firebase" className="self-start rounded-xl bg-brand px-4 py-2 text-sm text-white">راه‌اندازی Firebase</Link> : <AuthPanel />}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <Button className="!min-h-14 !px-8 !text-base" onClick={start} loading={running} disabled={!online}><RefreshCw className="size-5" />همگام‌سازی</Button>
                <div className="min-w-48 flex-1"><div className="mb-1 flex justify-between text-sm"><span>{progress.message}</span><span>{fa(Math.round(progress.percent))}٪</span></div><Progress value={progress.percent} height={10} color={progress.stage === "error" ? "var(--bad)" : "var(--brand)"} /></div>
              </div>
              <ol className="grid gap-1.5 sm:grid-cols-2">{STAGES.map((s, i) => { const done = progress.stage === "done" || (idx > i && progress.stage !== "idle" && progress.stage !== "error"); const act = running && idx === i; return <li key={s.key} className={`flex items-center gap-2 text-sm ${done ? "text-good" : act ? "text-brand" : "text-muted"}`}>{done ? <CheckCircle2 className="size-4" /> : act ? <Loader2 className="size-4 animate-spin" /> : <Circle className="size-4" />}{s.label}</li>; })}</ol>
              {err && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{err}</p>}
              {result && (
                <div className="rounded-2xl bg-surface-2 p-4 text-sm">
                  <b className="mb-2 block">نتیجهٔ دقیق عملیات</b>
                  <ul className="grid gap-1 sm:grid-cols-2"><li>دریافت‌شده از ابر: <b>{fa(result.received)}</b></li><li>اعمال‌شده روی این دستگاه: <b>{fa(result.applied)}</b></li><li>ارسال‌شده به ابر: <b>{fa(result.pushed)}</b></li><li>بدون تغییر: <b>{fa(result.unchanged)}</b></li><li>تعارض جدید: <b className={result.conflicts ? "text-bad" : ""}>{fa(result.conflicts)}</b></li><li>تأیید صحت: <b className={result.verified ? "text-good" : "text-bad"}>{result.verified ? `موفق (${fa(result.verifiedCount)} رکورد)` : "ناموفق"}</b></li></ul>
                  {result.failed.length > 0 && <ul className="mt-2 text-xs text-bad">{result.failed.slice(0, 8).map((f) => <li key={f.key}>{f.key}: {f.error}</li>)}</ul>}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
      {conflicts.length > 0 && (
        <Card title={`تعارض‌ها (${fa(conflicts.length)})`} className="mt-4"><div className="flex flex-col gap-3">{conflicts.map((c) => <ConflictCard key={c.key + c.remote.rev} c={c} />)}</div></Card>
      )}
      <p className="mt-4 text-xs leading-6 text-muted">یادآوری: همگام‌سازی فقط با فشردن دکمهٔ بالا انجام می‌شود؛ اتصال مجدد اینترنت، ورود به برنامه یا ذخیرهٔ اطلاعات هیچ انتقالی ایجاد نمی‌کند. حذف‌ها نیز در همین فرایند منتقل می‌شوند.</p>
    </ModuleFrame>
  );
}
