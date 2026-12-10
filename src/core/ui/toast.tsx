"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { Button, Modal } from "./kit";

type Kind = "success" | "error" | "info";
interface T { id: number; kind: Kind; msg: string }
const listeners = new Set<(t: T) => void>();
let seq = 0;
const emit = (kind: Kind, msg: string) => listeners.forEach((l) => l({ id: ++seq, kind, msg }));

/** پیام‌های کوچک بازخورد عملیات (نه سیستم اعلان) */
export const toast = {
  success: (m: string) => emit("success", m),
  error: (m: string) => emit("error", m),
  info: (m: string) => emit("info", m),
};

let confirmFn: ((msg: string, danger: boolean) => Promise<boolean>) | null = null;
export function confirmDialog(message: string, danger = true): Promise<boolean> {
  return confirmFn ? confirmFn(message, danger) : Promise.resolve(typeof window !== "undefined" && window.confirm(message));
}

export function ToastHost() {
  const [items, setItems] = useState<T[]>([]);
  const [ask, setAsk] = useState<{ msg: string; danger: boolean; res: (v: boolean) => void } | null>(null);
  useEffect(() => {
    const l = (t: T) => {
      setItems((p) => [...p.slice(-3), t]);
      setTimeout(() => setItems((p) => p.filter((x) => x.id !== t.id)), t.kind === "error" ? 6000 : 3200);
    };
    listeners.add(l);
    confirmFn = (msg, danger) => new Promise((res) => setAsk({ msg, danger, res }));
    return () => {
      listeners.delete(l);
      confirmFn = null;
    };
  }, []);
  const close = (v: boolean) => {
    ask?.res(v);
    setAsk(null);
  };
  return (
    <>
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[120] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="anim-pop pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-sm shadow-2xl">
            {t.kind === "success" ? <CheckCircle2 className="size-5 shrink-0 text-good" /> : t.kind === "error" ? <XCircle className="size-5 shrink-0 text-bad" /> : <Info className="size-5 shrink-0 text-info" />}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
      <Modal open={!!ask} onClose={() => close(false)} title="تأیید" footer={<><Button variant="ghost" onClick={() => close(false)}>انصراف</Button><Button variant={ask?.danger ? "danger" : "primary"} onClick={() => close(true)}>تأیید</Button></>}>
        <p className="leading-8">{ask?.msg}</p>
      </Modal>
    </>
  );
}
