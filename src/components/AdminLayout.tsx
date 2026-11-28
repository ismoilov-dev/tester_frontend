import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { logout, me } from "../api/admin";
import { usePlans, usePremium } from "../hooks/useBilling";
import { daysLeft, fmtSum } from "../lib/format";
import { planPrice } from "../lib/plans";
import { useAuth } from "../stores/auth";
import { useFeedbackPrompt } from "../stores/feedback";
import Crown from "./Crown";
import AccountMenu from "./AccountMenu";
import FeedbackModal from "./FeedbackModal";
import PaywallModal from "./PaywallModal";
import PayModal from "./PayModal";
import PremiumWatcher from "./PremiumWatcher";

const BANNER_KEY = "tester.premium.bannerHidden";
function readSession(k: string) { try { return sessionStorage.getItem(k); } catch { return null; } }
function writeSession(k: string, v: string) { try { sessionStorage.setItem(k, v); } catch { /* storage yo'q */ } }

const NAV = [
  { to: "/admin", label: "Testlar", end: true,
    icon: <><rect x="3" y="2" width="10" height="12" rx="2" /><path d="M6 6h4M6 9h4M6 12h2" /></> },
  { to: "/admin/groups", label: "Guruhlar", end: false,
    icon: <><circle cx="6" cy="6" r="2.25" /><path d="M2 13c.4-2 2-3.25 4-3.25S9.6 11 10 13" /><circle cx="11.5" cy="5.5" r="1.75" /><path d="M11 9.6c1.6 0 2.7 1 3 2.9" /></> },
];

export default function AdminLayout() {
  const user = useAuth(s => s.user);
  const nav = useNavigate();
  const location = useLocation();
  // feedback_due backenddan — sahifa yangilansa ham to'g'ri holat
  const meQ = useQuery({ queryKey: ["me"], queryFn: me, retry: false, staleTime: 60_000 });
  const feedbackDue = meQ.data?.feedback_due;
  const isSuper = meQ.data?.role === "superadmin";
  const { billing, state } = usePremium();
  const plans = usePlans(!!billing).data;
  const left = state?.left ?? daysLeft(meQ.data?.access_until);
  const hasAccess = billing?.has_access ?? meQ.data?.has_access;
  const [bannerHidden, setBannerHidden] = useState(() => readSession(BANNER_KEY) === "1");
  const showBanner = !isSuper && !bannerHidden && hasAccess !== undefined && state?.status !== "pending" && (!hasAccess || left <= 3);
  const minPrice = fmtSum(planPrice("teacher", plans, billing));
  useEffect(() => { if (feedbackDue) useFeedbackPrompt.getState().ask(); }, [feedbackDue]);

  async function onLogout() {
    const refresh = useAuth.getState().refresh;
    if (refresh) await logout(refresh).catch(() => {});
    useAuth.getState().clear();
    nav("/admin/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/admin" className="flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
            <span className="gradient-aurora relative h-7 w-7 rounded-full">
              {state?.isPremium && (
                <span title="Premium" className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-bg shadow-sm ring-1 ring-border">
                  <Crown className="h-2.5 w-2.5 text-warning" />
                </span>
              )}
            </span>
            Tester
          </Link>
          <nav className="ml-3 mr-auto flex items-center gap-0.5 rounded-full bg-surface-100 p-1 sm:absolute sm:left-1/2 sm:m-0 sm:-translate-x-1/2">
            {NAV.map(l => {
              const active = l.end ? location.pathname === "/admin" || location.pathname.startsWith("/admin/exams") : location.pathname.startsWith(l.to);
              return (
                <NavLink key={l.to} to={l.to} end={l.end} aria-current={active ? "page" : undefined}
                  className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition sm:px-4 ${active ? "bg-bg text-ink shadow-sm ring-1 ring-border" : "text-ink-muted hover:text-ink"}`}>
                  <svg aria-hidden viewBox="0 0 16 16" className="hidden h-4 w-4 sm:block" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">{l.icon}</svg>
                  {l.label}
                </NavLink>
              );
            })}
          </nav>
          <AccountMenu user={user} state={state} isSuper={isSuper} onLogout={onLogout} />
        </div>
      </header>
      {showBanner && (
        <div className={`flex items-center justify-center gap-3 border-b border-border px-4 py-2.5 text-sm ${hasAccess ? "bg-peach/50" : "bg-blush/50"}`}>
          <p className="text-center">
            {!hasAccess
              ? <>Obuna tugagan. Testni nashr qilish, tahlil va eksport yopiq. Premium {minPrice} dan.</>
              : state?.isPremium
                ? <>Premium tugashiga <b>{left} kun</b> qoldi.</>
                : <>Sinov muddati <b>{left} kunda</b> tugaydi. Premium {minPrice} dan.</>}
            {" "}
            <Link to="/admin/billing" className="font-semibold underline underline-offset-2">
              {state?.isPremium ? "Uzaytirish" : "Tarifni ko'rish"}
            </Link>
          </p>
          <button type="button" aria-label="Yopish" className="text-ink-muted hover:text-ink"
            onClick={() => { writeSession(BANNER_KEY, "1"); setBannerHidden(true); }}>✕</button>
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <FeedbackModal />
      {!isSuper && <><PayModal /><PaywallModal billing={billing} plans={plans} /><PremiumWatcher billing={billing} /></>}
    </div>
  );
}
