"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Download, HardDriveDownload, Moon, RotateCcw, ShieldAlert, Sun, Upload } from "lucide-react";
import { usePrefs } from "@/core/db/hooks";
import { store } from "@/core/db/store";
import { COL_LABELS } from "@/core/db/types";
import { SCHEMA_VERSION } from "@/core/db/migrations";
import { createBackup, downloadText, hasUndoRestore, restoreBackup, undoRestore, validateBackup, type BackupCheck } from "@/core/backup";
import { CURRENCY_OPTIONS, fa, fmtNum } from "@/core/lib/fa";
import { formatStamp, today } from "@/core/lib/jalali";
import { cn } from "@/core/lib/utils";
import { NumberInput } from "@/core/ui/form";
import { Badge, Button, Card, Modal } from "@/core/ui/kit";
import { confirmDialog, toast } from "@/core/ui/toast";
import { getFirebaseConfig, hasLocalFirebaseConfig, parseFirebaseConfigText, saveFirebaseConfig } from "@/core/sync/firebase";
import { APP_VERSION, CHANGELOG } from "@/core/version";
import { ModuleFrame, useTab } from "@/shell/ModuleFrame";
import { useApp } from "@/shell/providers";
import { AuthPanel } from "./auth";

const RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // هر کاربر فقط به داده‌های حساب خودش دسترسی دارد
    match /users/{uid}/records/{recordId} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.rev is int
        && request.resource.data.payload is string
        && request.resource.data.payload.size() < 950000;
      allow delete: if false;
    }
    match /{document=**} { allow read, write: if false; }
  }
}`;

function Row({ label, children, help }: { label: string; children: React.ReactNode; help?: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 py-3 last:border-0"><div><div className="text-sm font-medium">{label}</div>{help && <div className="text-xs text-muted">{help}</div>}</div><div className="w-full sm:w-56">{children}</div></div>;
}

function FirebaseSettings() {
  const { fbConfigured, user } = useApp();
  const [txt, setTxt] = useState("");
  const cfg = typeof window !== "undefined" ? getFirebaseConfig() : null;
  const save = () => {
    const c = parseFirebaseConfigText(txt);
    if (!c) return toast.error("firebaseConfig معتبر نیست؛ باید حداقل apiKey و projectId داشته باشد");
    saveFirebaseConfig(c);
    toast.success("پیکربندی ذخیره شد؛ برنامه دوباره بارگذاری می‌شود");
    setTimeout(() => location.reload(), 900);
  };
  return (
    <div className="flex flex-col gap-4">
      <Card title="وضعیت Firebase">
        <div className="flex flex-wrap items-center gap-3 text-sm"><Badge tone={fbConfigured ? "good" : "warn"}>{fbConfigured ? "پیکربندی شده" : "پیکربندی نشده"}</Badge>{cfg && <span className="text-muted" dir="ltr">project: {cfg.projectId}</span>}<Badge tone={user ? "good" : "neutral"}>{user ? "وارد شده" : "وارد نشده"}</Badge></div>
        {hasLocalFirebaseConfig() && <Button className="mt-3" variant="danger" size="sm" onClick={async () => { if (await confirmDialog("پیکربندی Firebase از این دستگاه حذف شود؟ داده‌های محلی دست‌نخورده می‌مانند.", true)) { saveFirebaseConfig(null); location.reload(); } }}>حذف پیکربندی از این دستگاه</Button>}
      </Card>
      <Card title="محل ورود firebaseConfig">
        <p className="mb-2 text-sm leading-7">متن <code dir="ltr">firebaseConfig</code> را از کنسول Firebase کپی کرده و اینجا بچسبانید (JSON یا کد جاوااسکریپت). اطلاعات فقط در مرورگر همین دستگاه ذخیره می‌شود. (راه جایگزین برای توسعه‌دهنده: متغیرهای محیطی <code dir="ltr">NEXT_PUBLIC_FIREBASE_API_KEY</code> و <code dir="ltr">NEXT_PUBLIC_FIREBASE_PROJECT_ID</code> و …)</p>
        <textarea dir="ltr" className="inp font-mono text-xs" rows={8} placeholder={`const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...firebaseapp.com",\n  projectId: "...",\n  appId: "..."\n};`} value={txt} onChange={(e) => setTxt(e.target.value)} />
        <Button className="mt-3" onClick={save}>ذخیره پیکربندی</Button>
      </Card>
      <Card title="راه‌اندازی گام‌به‌گام">
        <ol className="list-decimal space-y-2 pr-5 text-sm leading-7">
          <li>در <b dir="ltr">console.firebase.google.com</b> یک پروژه بسازید (Google Analytics لازم نیست).</li>
          <li>از Build ← Authentication ← Sign-in method، روش «Email/Password» را فعال کنید.</li>
          <li>از Build ← Firestore Database یک دیتابیس (Production mode) بسازید.</li>
          <li>در تب Rules، قوانین زیر را جایگزین و Publish کنید.</li>
          <li>از Project settings ← Your apps یک اپ «Web» ثبت کنید و <code dir="ltr">firebaseConfig</code> را در کادر بالا بچسبانید.</li>
          <li>در Authentication ← Settings ← Authorized domains، دامنهٔ انتشار برنامه را اضافه کنید.</li>
          <li>در «حساب کاربری» یک‌بار ثبت‌نام و در بقیهٔ دستگاه‌ها با همان ایمیل/رمز وارد شوید؛ سپس از صفحهٔ «همگام‌سازی» استفاده کنید.</li>
        </ol>
        <div className="mt-3 flex items-center justify-between"><b className="text-sm">قوانین امنیتی Firestore (فایل <code dir="ltr">firestore.rules</code> هم در پروژه هست)</b><Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(RULES).then(() => toast.success("کپی شد"))}><Copy className="size-4" />کپی</Button></div>
        <pre dir="ltr" className="mt-2 overflow-x-auto rounded-2xl bg-surface-2 p-4 text-xs leading-6">{RULES}</pre>
      </Card>
    </div>
  );
}

function BackupSettings() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<BackupCheck | null>(null);
  const [last, setLast] = useState<{ at: string } | undefined>();
  const [canUndo, setCanUndo] = useState(false);
  const refresh = () => { store.getMeta<{ at: string }>("lastBackup").then(setLast); hasUndoRestore(store).then(setCanUndo); };
  useEffect(refresh, []);
  async function backup() {
    setBusy(true);
    try {
      const f = await createBackup(store);
      downloadText(JSON.stringify(f), `lifeos-backup-${today()}.json`);
      toast.success("نسخهٔ پشتیبان ساخته و دانلود شد");
      refresh();
    } catch { toast.error("تهیهٔ نسخهٔ پشتیبان ناموفق بود"); } finally { setBusy(false); }
  }
  async function pick(f?: File) {
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      const c = await validateBackup(obj);
      setCheck(c);
      if (!c.ok) toast.error("فایل پشتیبان معتبر نیست");
    } catch { setCheck({ ok: false, errors: ["فایل JSON معتبر نیست یا خراب است"] }); toast.error("خواندن فایل ناموفق بود"); }
    if (fileRef.current) fileRef.current.value = "";
  }
  async function doRestore() {
    if (!check || !check.ok) return;
    setBusy(true);
    try {
      const r = await restoreBackup(store, check.file);
      toast.success(`بازیابی انجام شد (${fa(r.restored)} رکورد به‌روزشده)`);
      setCheck(null); refresh();
    } catch (e) { toast.error("بازیابی ناموفق بود؛ اطلاعات فعلی دست‌نخورده ماند: " + (e instanceof Error ? e.message : "")); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="تهیه نسخه پشتیبان" icon={<HardDriveDownload className="size-5 text-brand" />}>
        <p className="mb-3 text-sm leading-7 text-muted">خروجی کامل تمام ماژول‌ها و تنظیمات در یک فایل نسخه‌بندی‌شده (JSON) با کنترل سلامت (SHA-256). پشتیبان‌گیری خودکار وجود ندارد؛ هر زمان خواستید این دکمه را بزنید.</p>
        <Button onClick={backup} loading={busy}><Download className="size-4" />تهیه نسخه پشتیبان</Button>
        <p className="mt-3 text-xs text-muted">آخرین نسخه: {last ? formatStamp(last.at) : "هنوز تهیه نشده"}</p>
      </Card>
      <Card title="بازیابی اطلاعات" icon={<Upload className="size-5 text-warn" />}>
        <p className="mb-3 text-sm leading-7 text-muted">پیش از جایگزینی، ساختار، نسخه و سلامت فایل بررسی و خلاصهٔ آن نمایش داده می‌شود. بازیابی اتمیک است: در صورت هر خطا هیچ تغییری اعمال نمی‌شود. از وضعیت فعلی یک نسخهٔ بازگشت داخلی نگه داشته می‌شود.</p>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => fileRef.current?.click()}>بازیابی اطلاعات</Button>
          {canUndo && <Button variant="ghost" onClick={async () => { if (await confirmDialog("به وضعیت پیش از آخرین بازیابی برگردیم؟", false)) { try { await undoRestore(store); toast.success("به وضعیت قبل بازگشت"); refresh(); } catch { toast.error("بازگشت ناموفق بود"); } } }}><RotateCcw className="size-4" />بازگشت به قبل از آخرین بازیابی</Button>}</div>
      </Card>
      <Modal open={!!check} onClose={() => setCheck(null)} title="بررسی فایل پشتیبان" wide
        footer={<><Button variant="ghost" onClick={() => setCheck(null)}>لغو عملیات</Button>{check?.ok && <Button variant="danger" loading={busy} onClick={doRestore}>تأیید و جایگزینی اطلاعات</Button>}</>}>
        {check && !check.ok && <ul className="list-disc space-y-1 pr-5 text-sm text-bad">{check.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        {check?.ok && (
          <div className="flex flex-col gap-3 text-sm">
            <p className="flex items-start gap-2 rounded-xl bg-warn/12 p-3 text-warn"><ShieldAlert className="mt-0.5 size-5 shrink-0" />هشدار: با ادامه، اطلاعات فعلی این دستگاه با محتوای فایل جایگزین می‌شود (رکوردهایی که در فایل نیستند حذف علامت‌گذاری می‌شوند و در همگام‌سازی بعدی منتقل خواهند شد).</p>
            <div className="grid gap-1 sm:grid-cols-2"><div>تاریخ تهیه: <b>{formatStamp(check.file.createdAt)}</b></div><div>نسخهٔ برنامه: <b>{fa(check.file.appVersion)}</b></div><div>نسخهٔ ساختار داده: <b>{fa(check.file.schemaVersion)}</b> (فعلی: {fa(SCHEMA_VERSION)})</div><div>سلامت (checksum): <b className="text-good">تأیید شد</b></div></div>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-line"><table className="w-full text-xs"><tbody>{check.summary.filter((s) => s.count > 0).map((s) => <tr key={s.col} className="border-b border-line/60 last:border-0"><td className="px-3 py-1.5">{COL_LABELS[s.col]}</td><td className="px-3 py-1.5 font-bold">{fa(s.count)}</td></tr>)}</tbody></table></div>
            {check.warnings.length > 0 && <ul className="list-disc pr-5 text-xs text-muted">{check.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          </div>
        )}
      </Modal>
    </div>
  );
}

function About() {
  const [est, setEst] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const [msg, setMsg] = useState("");
  useEffect(() => { (async () => { const e = await navigator.storage?.estimate?.(); const p = await navigator.storage?.persisted?.(); setEst({ usage: e?.usage, quota: e?.quota, persisted: p }); })(); }, []);
  async function check() {
    setMsg("در حال بررسی…");
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return setMsg("Service Worker فعال نیست (فقط در نسخهٔ منتشرشده فعال است)");
    await reg.update();
    setMsg(reg.waiting ? "نسخهٔ جدید آماده است؛ نوار به‌روزرسانی بالای صفحه را ببینید" : "شما از آخرین نسخه استفاده می‌کنید");
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="نسخه و ذخیره‌سازی">
        <Row label="نسخهٔ برنامه"><b>{fa(APP_VERSION)}</b></Row>
        <Row label="نسخهٔ ساختار داده"><b>{fa(SCHEMA_VERSION)}</b></Row>
        <Row label="شناسهٔ این دستگاه"><span className="break-all font-mono text-[11px]" dir="ltr">{store.deviceId}</span></Row>
        <Row label="حجم داده‌ها" help="IndexedDB"><span>{est.usage != null ? `${fmtNum(est.usage / 1048576, 2)} مگابایت` : "—"}</span></Row>
        <Row label="ذخیره‌سازی پایدار" help="جلوگیری از پاک‌شدن خودکار داده توسط مرورگر"><Button size="sm" variant={est.persisted ? "soft" : "outline"} onClick={async () => { const ok = await navigator.storage?.persist?.(); setEst({ ...est, persisted: !!ok }); toast[ok ? "success" : "info"](ok ? "ذخیره‌سازی پایدار فعال شد" : "مرورگر درخواست را نپذیرفت (نصب PWA کمک می‌کند)"); }}>{est.persisted ? "فعال ✓" : "درخواست فعال‌سازی"}</Button></Row>
        <div className="mt-3 flex flex-wrap items-center gap-3"><Button variant="outline" size="sm" onClick={check}>بررسی نسخهٔ جدید</Button><span className="text-xs text-muted">{msg}</span></div>
        <p className="mt-3 text-xs leading-6 text-muted">به‌روزرسانی برنامه هرگز داده‌ها را حذف نمی‌کند: داده‌ها در IndexedDB هستند و مهاجرت‌های نسخه‌بندی‌شده پیش از اعمال، اسنپ‌شات می‌گیرند.</p>
      </Card>
      <Card title="تغییرات نسخه‌ها (Changelog)">
        {CHANGELOG.map((c) => (<div key={c.version} className="mb-3"><div className="flex items-center gap-2"><Badge tone="brand">{fa(c.version)}</Badge><b>{c.title}</b><span className="text-xs text-muted">{fa(c.date)}</span></div><ul className="mt-1 list-disc space-y-0.5 pr-5 text-sm text-muted">{c.items.map((i) => <li key={i}>{i}</li>)}</ul></div>))}
      </Card>
    </div>
  );
}

export default function SettingsModule({ sub }: { sub?: string }) {
  const tab = useTab("settings", sub);
  const { theme, setTheme } = useApp();
  const [prefs, setPrefs] = usePrefs();
  return (
    <ModuleFrame mod="settings" sub={sub}>
      {tab === "account" && <AuthPanel />}
      {tab === "firebase" && <FirebaseSettings />}
      {tab === "backup" && <BackupSettings />}
      {tab === "appearance" && (
        <Card title="ظاهر و تم">
          <p className="mb-3 text-sm text-muted">انتخاب شما ذخیره می‌شود و در دفعات بعد حفظ خواهد شد.</p>
          <div className="grid max-w-md grid-cols-2 gap-3">
            {([["light", "روشن", Sun], ["dark", "تاریک", Moon]] as const).map(([k, l, I]) => <button key={k} onClick={() => setTheme(k)} className={cn("flex flex-col items-center gap-2 rounded-2xl border-2 p-5 transition", theme === k ? "border-brand bg-brand-soft" : "border-line")}><I className="size-7" /><b>{l}</b></button>)}
          </div>
        </Card>
      )}
      {tab === "locale" && (
        <Card title="زبان و تقویم">
          <Row label="زبان رابط کاربری"><select className="inp" disabled><option>فارسی</option></select></Row>
          <Row label="تقویم"><select className="inp" disabled><option>شمسی (جلالی)</option></select></Row>
          <Row label="نمایش اعداد فارسی"><button role="switch" aria-checked={prefs.persianDigits} onClick={() => setPrefs({ persianDigits: !prefs.persianDigits })} className={cn("relative h-7 w-12 rounded-full transition", prefs.persianDigits ? "bg-brand" : "bg-line")}><span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", prefs.persianDigits ? "right-0.5" : "right-[1.375rem]")} /></button></Row>
          <Row label="ارز پایه" help="مجموع دارایی‌ها و گزارش‌ها به این ارز نمایش داده می‌شوند"><select className="inp" value={prefs.baseCurrency} onChange={(e) => setPrefs({ baseCurrency: e.target.value })}>{CURRENCY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Row>
        </Card>
      )}
      {tab === "modules" && (
        <Card title="تنظیمات ماژول‌ها">
          <Row label="سلامت: حداقل محدودهٔ هدف قند (mg/dL)"><NumberInput value={prefs.glucoseMin} onChange={(v) => v != null && setPrefs({ glucoseMin: v })} /></Row>
          <Row label="سلامت: حداکثر محدودهٔ هدف قند (mg/dL)"><NumberInput value={prefs.glucoseMax} onChange={(v) => v != null && setPrefs({ glucoseMax: v })} /></Row>
          <Row label="سلامت: هدف وزن (kg)"><NumberInput value={prefs.weightGoal} onChange={(v) => setPrefs({ weightGoal: v })} /></Row>
          <Row label="سلامت: قد (cm)"><NumberInput value={prefs.height} onChange={(v) => setPrefs({ height: v })} /></Row>
          <Row label="برنامه غذایی: نام نفر اول"><input className="inp" value={prefs.personA} onChange={(e) => setPrefs({ personA: e.target.value })} /></Row>
          <Row label="برنامه غذایی: نام نفر دوم"><input className="inp" value={prefs.personB} onChange={(e) => setPrefs({ personB: e.target.value })} /></Row>
          <Row label="عادت‌ها: روزهای استراحت مجاز در ماه (Habit Freeze)"><NumberInput value={prefs.freezePerMonth} onChange={(v) => v != null && setPrefs({ freezePerMonth: v })} /></Row>
          <Row label="یادگیری: هدف مطالعهٔ روزانه (دقیقه)" help="در محاسبهٔ امتیاز زندگی استفاده می‌شود"><NumberInput value={prefs.dailyStudyTargetMin} onChange={(v) => v != null && setPrefs({ dailyStudyTargetMin: v })} /></Row>
        </Card>
      )}
      {tab === "about" && <About />}
    </ModuleFrame>
  );
}
