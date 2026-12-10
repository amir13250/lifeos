"use client";
import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LogOut, Mail, ShieldCheck } from "lucide-react";
import { Button, Card } from "@/core/ui/kit";
import { toast } from "@/core/ui/toast";
import { mapAuthError, resetPassword, signIn, signOutUser, signUp } from "@/core/sync/firebase";
import { useApp } from "@/shell/providers";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function AuthPanel() {
  const { user, fbConfigured, authReady } = useApp();
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ email?: string; pw?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  if (!fbConfigured)
    return (
      <Card title="حساب کاربری">
        <p className="text-sm leading-7">برنامه بدون حساب هم کاملاً کار می‌کند و اطلاعات فقط روی همین دستگاه ذخیره می‌شود. برای همگام‌سازی بین دستگاه‌ها ابتدا Firebase را پیکربندی کنید.</p>
        <Link href="/settings/firebase" className="mt-3 inline-flex rounded-xl bg-brand px-4 py-2 text-sm text-white">راه‌اندازی Firebase</Link>
      </Card>
    );
  if (!authReady) return <Card title="حساب کاربری"><p className="text-sm text-muted">در حال بررسی نشست…</p></Card>;
  if (user)
    return (
      <Card title="حساب کاربری" icon={<ShieldCheck className="size-5 text-good" />}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><div className="text-xs text-muted">حساب متصل</div><div className="font-bold" dir="ltr">{user.email}</div><div className="mt-1 text-xs text-muted">تمام دستگاه‌ها با همین حساب وارد می‌شوند و یک مجموعه داده مشترک دارند.</div></div>
          <Button variant="danger" loading={busy} onClick={async () => { setBusy(true); try { await signOutUser(); toast.success("از حساب خارج شدید؛ داده‌های محلی حفظ شد"); } catch (e) { toast.error(mapAuthError(e)); } finally { setBusy(false); } }}><LogOut className="size-4" />خروج از حساب</Button>
        </div>
      </Card>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: typeof err = {};
    if (!EMAIL_RE.test(email.trim())) er.email = "ایمیل معتبر وارد کنید";
    if (mode !== "reset" && pw.length < 6) er.pw = "رمز عبور حداقل ۶ کاراکتر باشد";
    setErr(er);
    if (er.email || er.pw) return;
    setBusy(true);
    try {
      if (mode === "login") await signIn(email.trim(), pw);
      else if (mode === "signup") await signUp(email.trim(), pw);
      else { await resetPassword(email.trim()); toast.success("لینک بازیابی رمز به ایمیل ارسال شد"); setMode("login"); }
      if (mode !== "reset") toast.success(mode === "login" ? "ورود موفق بود" : "حساب ساخته شد");
    } catch (x) {
      setErr({ form: mapAuthError(x) });
    } finally { setBusy(false); }
  }
  return (
    <Card title={mode === "login" ? "ورود به حساب" : mode === "signup" ? "ثبت‌نام" : "بازیابی رمز عبور"} icon={<Mail className="size-5 text-brand" />}>
      <form onSubmit={submit} className="flex max-w-md flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1.5 text-sm"><span className="text-muted">ایمیل</span><input className="inp" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />{err.email && <span className="text-xs text-bad">{err.email}</span>}</label>
        {mode !== "reset" && (
          <label className="flex flex-col gap-1.5 text-sm"><span className="text-muted">رمز عبور</span>
            <div className="relative"><input className="inp !pl-11" type={show ? "text" : "password"} dir="ltr" autoComplete={mode === "login" ? "current-password" : "new-password"} value={pw} onChange={(e) => setPw(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted" aria-label={show ? "مخفی کردن رمز" : "نمایش رمز"}>{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></div>
            {err.pw && <span className="text-xs text-bad">{err.pw}</span>}</label>
        )}
        {err.form && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{err.form}</p>}
        <Button type="submit" loading={busy}>{mode === "login" ? "ورود" : mode === "signup" ? "ساخت حساب" : "ارسال لینک بازیابی"}</Button>
        <div className="flex flex-wrap gap-3 text-sm">
          {mode !== "login" && <button type="button" className="text-brand" onClick={() => setMode("login")}>ورود</button>}
          {mode !== "signup" && <button type="button" className="text-brand" onClick={() => setMode("signup")}>ثبت‌نام</button>}
          {mode !== "reset" && <button type="button" className="text-muted" onClick={() => setMode("reset")}>رمز را فراموش کرده‌ام</button>}
        </div>
        {mode === "signup" && <p className="text-xs leading-6 text-muted">LifeOS یک حساب مشترک دارد: فقط یک‌بار ثبت‌نام کنید و در سایر دستگاه‌ها «ورود» بزنید. پس از ساخت حساب، توصیه می‌شود ثبت‌نام جدید را در کنسول Firebase ببندید.</p>}
      </form>
    </Card>
  );
}
