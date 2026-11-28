import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { useEffect, useState, type KeyboardEvent } from "react";
import { getBot } from "../api/admin";
import { copyText } from "../lib/format";
import { toast } from "./toast";
import { Button } from "./ui";

export const MAX_PARENTS = 3;

/** Bot ma'lumoti: ochiq endpoint, kamdan-kam o'zgaradi */
export const useBot = () => useQuery({ queryKey: ["telegram", "bot"], queryFn: getBot, staleTime: 10 * 60_000, retry: 1 });

/** Telefon raqamlari chip-input (ko'pi bilan 3 ta). Format erkin — backend normallashtiradi. */
export function PhoneChips({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState("");
  const full = value.length >= MAX_PARENTS;
  function commit() {
    const v = draft.trim();
    if (!v) return;
    if (!full && !value.includes(v)) onChange([...value, v]);
    setDraft("");
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === "Tab") { if (draft.trim()) { e.preventDefault(); commit(); } }
    else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
  }
  return (
    <div className={`flex min-h-11 flex-wrap items-center gap-1.5 rounded-md border border-border-strong bg-bg px-2 py-1.5 focus-within:border-ink ${disabled ? "opacity-45" : ""}`}>
      {value.map(p => (
        <span key={p} className="inline-flex h-7 items-center gap-1 rounded-full bg-surface-100 pl-3 pr-1 font-mono text-[13px]">
          {p}
          <button type="button" aria-label={`${p} ni o'chirish`} disabled={disabled} onClick={() => onChange(value.filter(x => x !== p))}
            className="flex h-5 w-5 items-center justify-center rounded-full text-ink-muted hover:bg-surface-200 hover:text-ink">✕</button>
        </span>
      ))}
      {!full && (
        <input value={draft} disabled={disabled} inputMode="tel" onChange={e => setDraft(e.target.value)} onKeyDown={onKey} onBlur={commit}
          placeholder={value.length ? "yana raqam" : "90 123 45 67"} className="h-7 min-w-28 flex-1 bg-transparent px-1 text-sm outline-none" />
      )}
    </div>
  );
}

/** Katta shriftli kod + nusxa olish */
export function CodeCopy({ code, size = "md" }: { code: string; size?: "sm" | "md" }) {
  return (
    <button type="button" title="Nusxa olish"
      onClick={async () => toast(await copyText(code) ? "Kod nusxalandi" : "Nusxalab bo'lmadi")}
      className={`inline-flex items-center gap-1.5 rounded-md bg-surface-100 font-mono font-semibold tracking-[0.15em] transition hover:bg-surface-200 ${size === "md" ? "h-9 px-3 text-base" : "h-7 px-2 text-[13px]"}`}>
      {code}
      <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" strokeWidth={1.6}><rect x="5" y="5" width="8" height="8" rx="1.5" /><path d="M3 10.5V4a1 1 0 0 1 1-1h6.5" /></svg>
    </button>
  );
}

/** «Ota-onalar uchun bot» kartochkasi: havola, QR, chop etish. Bot o'chiq bo'lsa hech narsa ko'rsatmaydi. */
export function BotCard() {
  const bot = useBot().data;
  const url = bot?.enabled && bot.username ? `https://t.me/${bot.username}` : "";
  const [qr, setQr] = useState("");
  useEffect(() => { if (url) QRCode.toDataURL(url, { width: 360, margin: 1 }).then(setQr).catch(() => setQr("")); }, [url]);
  if (!url) return null;

  function print() {
    const w = window.open("", "_blank", "width=600,height=760");
    if (!w) { toast("Brauzer yangi oynani blokladi", "error"); return; }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Ota-onalar uchun bot</title>
      <style>body{font-family:system-ui,sans-serif;text-align:center;padding:48px;color:#111}h1{font-size:26px;margin:0 0 8px}
      p{font-size:16px;line-height:1.5;margin:6px 0}img{width:300px;height:300px;margin:24px auto}ol{text-align:left;max-width:420px;margin:16px auto;font-size:15px;line-height:1.7}</style>
      </head><body><h1>Farzandingiz natijalarini Telegram'da oling</h1>
      <p>Telefon kamerasi bilan QR kodni skanerlang yoki havolani oching:</p>
      <img src="${qr}" alt="QR"><p><b>${url}</b></p>
      <ol><li>Botni oching va <b>/start</b> bosing</li><li>«📱 Raqamni yuborish» tugmasini bosing</li>
      <li>Raqamingiz topilmasa, o'qituvchi bergan 6 belgili kodni yozing</li></ol>
      <script>window.onload=()=>{window.print()}</script></body></html>`);
    w.document.close();
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border p-5 sm:flex-row sm:items-center">
      {qr ? <img src={qr} alt="Bot QR kodi" className="h-28 w-28 shrink-0 self-center rounded-md border border-border" /> : <div className="h-28 w-28 shrink-0 rounded-md bg-surface-100" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Ota-onalar uchun bot</p>
        <p className="mt-1 text-[13px] text-ink-muted">
          Ota-ona botni ochib, <b>/start</b> → «📱 Raqamni yuborish» ni bosadi. Raqami ro'yxatda bo'lmasa, o'quvchi kodini yozadi.
        </p>
        <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block font-mono text-sm underline underline-offset-2">{url.replace("https://", "")}</a>
      </div>
      <div className="flex gap-2 sm:flex-col">
        <Button variant="secondary" size="sm" onClick={async () => toast(await copyText(url) ? "Havola nusxalandi" : "Nusxalab bo'lmadi")}>Nusxa olish</Button>
        <Button variant="secondary" size="sm" disabled={!qr} onClick={print}>Chop etish</Button>
      </div>
    </div>
  );
}
