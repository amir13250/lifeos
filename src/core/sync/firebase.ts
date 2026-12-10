import type { ColName } from "../db/types";
import type { PushDoc, RemoteDoc, RemoteRepo } from "./engine";

/**
 * اتصال به Firebase (Auth + Firestore).
 * - پیکربندی از «تنظیمات ← همگام‌سازی Firebase» (ذخیره در localStorage) یا متغیرهای NEXT_PUBLIC_FIREBASE_* خوانده می‌شود.
 * - Firestore عمداً بدون Offline Persistence و بدون onSnapshot استفاده می‌شود تا هیچ انتقال خودکاری رخ ندهد.
 */
export interface FbConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}
const LS_KEY = "lifeos.firebaseConfig";

export function getFirebaseConfig(): FbConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const s = localStorage.getItem(LS_KEY);
    if (s) {
      const c = JSON.parse(s) as FbConfig;
      if (c.apiKey && c.projectId) return c;
    }
  } catch {
    /* ignore */
  }
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (apiKey && projectId) {
    return {
      apiKey,
      projectId,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };
  }
  return null;
}
export function saveFirebaseConfig(c: FbConfig | null) {
  if (c) localStorage.setItem(LS_KEY, JSON.stringify(c));
  else localStorage.removeItem(LS_KEY);
}
export function hasLocalFirebaseConfig() {
  return typeof window !== "undefined" && !!localStorage.getItem(LS_KEY);
}

/** پذیرش متن چسبانده‌شده از کنسول Firebase (JSON یا شیء جاوااسکریپت) */
export function parseFirebaseConfigText(text: string): FbConfig | null {
  const get = (k: string) => {
    const m = text.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    return m ? m[1] : undefined;
  };
  const apiKey = get("apiKey");
  const projectId = get("projectId");
  if (!apiKey || !projectId) return null;
  return { apiKey, projectId, authDomain: get("authDomain"), storageBucket: get("storageBucket"), messagingSenderId: get("messagingSenderId"), appId: get("appId") };
}

export interface FbUser {
  uid: string;
  email: string | null;
}

let bootP: Promise<{ auth: import("firebase/auth").Auth; db: import("firebase/firestore").Firestore }> | null = null;
async function boot() {
  if (bootP) return bootP;
  const cfg = getFirebaseConfig();
  if (!cfg) throw new Error("Firebase پیکربندی نشده است");
  bootP = (async () => {
    const { initializeApp, getApps, getApp } = await import("firebase/app");
    const { getAuth } = await import("firebase/auth");
    const { getFirestore } = await import("firebase/firestore");
    const app = getApps().length ? getApp() : initializeApp(cfg);
    return { auth: getAuth(app), db: getFirestore(app) };
  })();
  bootP.catch(() => (bootP = null));
  return bootP;
}

export function mapAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const m: Record<string, string> = {
    "auth/invalid-email": "ایمیل نامعتبر است",
    "auth/user-not-found": "حسابی با این ایمیل پیدا نشد",
    "auth/wrong-password": "رمز عبور اشتباه است",
    "auth/invalid-credential": "ایمیل یا رمز عبور اشتباه است",
    "auth/email-already-in-use": "این ایمیل قبلاً ثبت‌نام شده است",
    "auth/weak-password": "رمز عبور باید حداقل ۶ کاراکتر باشد",
    "auth/network-request-failed": "اتصال اینترنت برقرار نیست",
    "auth/too-many-requests": "تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره تلاش کنید",
    "auth/operation-not-allowed": "ورود با ایمیل/رمز در کنسول Firebase فعال نشده است",
    "auth/missing-password": "رمز عبور را وارد کنید",
    "permission-denied": "دسترسی به داده‌ها مجاز نیست (قوانین Firestore را بررسی کنید)",
    unavailable: "سرویس Firebase در دسترس نیست (اینترنت را بررسی کنید)",
  };
  return m[code] ?? (e instanceof Error ? e.message : "خطای ناشناخته");
}

export async function onAuth(cb: (u: FbUser | null) => void): Promise<() => void> {
  const { auth } = await boot();
  const { onAuthStateChanged } = await import("firebase/auth");
  return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null));
}
export async function signIn(email: string, password: string) {
  const { auth } = await boot();
  const { signInWithEmailAndPassword } = await import("firebase/auth");
  await signInWithEmailAndPassword(auth, email, password);
}
export async function signUp(email: string, password: string) {
  const { auth } = await boot();
  const { createUserWithEmailAndPassword } = await import("firebase/auth");
  await createUserWithEmailAndPassword(auth, email, password);
}
export async function resetPassword(email: string) {
  const { auth } = await boot();
  const { sendPasswordResetEmail } = await import("firebase/auth");
  await sendPasswordResetEmail(auth, email);
}
export async function signOutUser() {
  const { auth } = await boot();
  const { signOut } = await import("firebase/auth");
  await signOut(auth);
}

/** بررسی اتصال واقعی به Firestore (فقط خواندن یک سند، از سرور) */
export async function checkFirebase(uid: string): Promise<boolean> {
  try {
    const { db } = await boot();
    const { collection, getDocsFromServer, limit, query } = await import("firebase/firestore");
    await getDocsFromServer(query(collection(db, "users", uid, "records"), limit(1)));
    return true;
  } catch {
    return false;
  }
}

type Row = Record<string, unknown>;
function toRemote(d: Row): RemoteDoc {
  const st = d.serverTime as { toMillis?: () => number } | undefined;
  return {
    col: d.col as ColName,
    id: String(d.rid),
    rev: Number(d.rev) || 0,
    payload: JSON.parse(String(d.payload ?? "{}")),
    deleted: !!d.deleted,
    updatedAt: String(d.updatedAt ?? ""),
    deviceId: String(d.deviceId ?? ""),
    serverTime: st?.toMillis ? st.toMillis() : 0,
  };
}

/** ساختار Firestore: users/{uid}/records/{col__id} */
export async function createFirestoreRemote(uid: string): Promise<RemoteRepo> {
  const { db } = await boot();
  const fs = await import("firebase/firestore");
  const colRef = fs.collection(db, "users", uid, "records");
  const refOf = (col: string, id: string) => fs.doc(db, "users", uid, "records", `${col}__${id}`);
  return {
    async pull(since) {
      const out: RemoteDoc[] = [];
      let last: import("firebase/firestore").QueryDocumentSnapshot | undefined;
      for (;;) {
        const parts = [] as import("firebase/firestore").QueryConstraint[];
        if (since != null) parts.push(fs.where("serverTime", ">", fs.Timestamp.fromMillis(Math.max(0, since))));
        parts.push(fs.orderBy("serverTime"));
        if (last) parts.push(fs.startAfter(last));
        parts.push(fs.limit(500));
        const snap = await fs.getDocsFromServer(fs.query(colRef, ...parts));
        snap.docs.forEach((d) => out.push(toRemote(d.data())));
        if (snap.docs.length < 500) break;
        last = snap.docs[snap.docs.length - 1];
      }
      return out;
    },
    async push(d: PushDoc, expectedRev: number) {
      const ref = refOf(d.col, d.id);
      return fs.runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        const cur = s.exists() ? Number(s.data().rev) || 0 : 0;
        if (cur !== expectedRev) return { ok: false as const, remote: s.exists() ? toRemote(s.data()) : null };
        tx.set(ref, { col: d.col, rid: d.id, rev: cur + 1, payload: JSON.stringify(d.payload), deleted: d.deleted, updatedAt: d.updatedAt, deviceId: d.deviceId, serverTime: fs.serverTimestamp() });
        return { ok: true as const, rev: cur + 1 };
      });
    },
    async fetch(keys) {
      const out: RemoteDoc[] = [];
      for (let i = 0; i < keys.length; i += 20) {
        const snaps = await Promise.all(keys.slice(i, i + 20).map((k) => fs.getDocFromServer(refOf(k.col, k.id))));
        snaps.forEach((s) => s.exists() && out.push(toRemote(s.data())));
      }
      return out;
    },
  };
}
