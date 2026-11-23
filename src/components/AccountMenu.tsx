import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { User } from "../api/types";
import type { PremiumState } from "../hooks/useBilling";
import { TRIAL_DAYS } from "../lib/plans";
import { usePayModal } from "../stores/payModal";
import Crown from "./Crown";
import { Button } from "./ui";

function Avatar({ user, size }: { user: User | null; size: string }) {
  const [broken, setBroken] = useState(false);
  const letter = (user?.full_name || user?.email || "?").trim().charAt(0).toUpperCase();
  if (user?.avatar_url && !broken)
    return <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)}
      className={`${size} rounded-full object-cover`} />;
  return <span className={`${size} gradient-aurora flex items-center justify-center rounded-full text-sm font-semibold`}>{letter}</span>;
}

/** Menyu ichidagi obuna kartasi: holatga qarab bitta asosiy harakat */
function PremiumCard({ state, onAction }: { state: PremiumState; onAction: () => void }) {
  const openPay = usePayModal(s => s.open);
  const upgrade = () => { onAction(); openPay(); };

  if (state.status === "pending")
    return (
      <Link to="/admin/billing" onClick={onAction} className="flex items-center gap-2.5 rounded-lg border border-border p-3 text-sm hover:bg-surface-100">
        <span className="h-2 w-2 shrink-0 rounded-full bg-warning motion-safe:animate-pulse" />
        <span><b className="font-semibold">Chek tekshirilmoqda</b><br /><span className="text-[12px] text-ink-muted">Odatda 1 soat ichida</span></span>
      </Link>
    );

  if (state.isPremium)
    return (
      <div className="relative overflow-hidden rounded-lg border border-border p-3">
        <div aria-hidden className="gradient-aurora pointer-events-none absolute inset-0 opacity-30" />
        <div className="relative flex items-center gap-3">
          <span className="gradient-aurora flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2 ring-bg">
            <Crown className="h-4 w-4 text-warning" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Premium faol</p>
            <p className={`text-[12px] ${state.left <= 3 ? "text-warning" : "text-ink-muted"}`}>{state.left} kun qoldi</p>
          </div>
          <Link to="/admin/billing" onClick={onAction} className="text-[13px] font-medium underline underline-offset-2">Uzaytirish</Link>
        </div>
      </div>
    );

  const expired = state.status === "expired";
  const pct = Math.min(100, Math.round((state.left / TRIAL_DAYS) * 100));
  return (
    <div className="relative overflow-hidden rounded-lg border border-border p-3">
      <div aria-hidden className={`pointer-events-none absolute inset-0 ${expired ? "bg-blush/40" : "gradient-aurora opacity-25"}`} />
      <div className="relative">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">{expired ? "Sinov muddati tugagan" : "Bepul sinov"}</p>
          {!expired && <p className={`text-[12px] ${state.left <= 3 ? "text-warning" : "text-ink-muted"}`}>{state.left} kun qoldi</p>}
        </div>
        {expired
          ? <p className="mt-1 text-[12px] text-ink-muted">Yangi testlarni nashr qilish uchun Premium kerak.</p>
          : <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-100"><div className="gradient-aurora h-full" style={{ width: `${pct}%` }} /></div>}
        <Button size="sm" className="mt-3 w-full" onClick={upgrade}>
          <Crown className="h-4 w-4 text-warning" />{expired ? "Premium olish" : "Premiumga o'tish"}
        </Button>
      </div>
    </div>
  );
}

/** Headerdagi akkaunt menyusi: avatar -> ism, email, obuna holati, havolalar, chiqish */
export default function AccountMenu({ user, state, isSuper, onLogout }:
  { user: User | null; state: PremiumState | null; isSuper: boolean; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", click);
    window.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); window.removeEventListener("keydown", key); };
  }, [open]);

  const close = () => setOpen(false);
  const firstName = (user?.full_name || user?.email || "").split(/[\s@]/)[0];
  const link = "block rounded-md px-3 py-2 text-sm transition hover:bg-surface-100";

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-2.5 transition hover:border-border-strong ${open ? "border-border-strong bg-surface-100" : "border-border"}`}>
        <span className="relative">
          <Avatar user={user} size="h-7 w-7" />
          {state?.isPremium && (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-bg shadow-sm ring-1 ring-border">
              <Crown className="h-2.5 w-2.5 text-warning" />
            </span>
          )}
          {state?.status === "pending" && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-bg motion-safe:animate-pulse" />}
          {(state?.status === "expired" || state?.status === "trial_ending") && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-bg" />}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-medium sm:inline">{firstName}</span>
        <svg aria-hidden viewBox="0 0 16 16" className={`h-3.5 w-3.5 text-ink-muted transition ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="m4 6 4 4 4-4" /></svg>
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-bg p-2 shadow-lg">
          <div className="flex items-center gap-3 px-2 py-2">
            <Avatar user={user} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user?.full_name || "Foydalanuvchi"}</p>
              <p className="truncate text-[12px] text-ink-muted">{user?.email}</p>
            </div>
          </div>
          {!isSuper && state && <div className="px-1 pb-1 pt-1"><PremiumCard state={state} onAction={close} /></div>}
          {!isSuper && (
            <div className="mt-1 border-t border-border pt-1">
              <Link to="/admin/billing" onClick={close} className={link}>Obuna va to'lovlar</Link>
            </div>
          )}
          <div className="mt-1 border-t border-border pt-1">
            <button type="button" onClick={() => { close(); onLogout(); }} className={`${link} w-full text-left text-danger`}>Chiqish</button>
          </div>
        </div>
      )}
    </div>
  );
}
