import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { addMember, listMembers, listPayments, removeMember } from "../../api/admin";
import { errMsg } from "../../api/errors";
import type { BillingInfo, Payment, PaymentStatus } from "../../api/types";
import Crown from "../../components/Crown";
import { toast } from "../../components/toast";
import { Badge, Button, Card, ErrorBox, FullPageSpinner, Input, type Tone } from "../../components/ui";
import { usePlans, usePremium } from "../../hooks/useBilling";
import { daysLeft, fmtDate, fmtSum } from "../../lib/format";
import { PLANS, planInfo, planPrice } from "../../lib/plans";
import { usePayModal } from "../../stores/payModal";

const FAQ: { q: string; a: string }[] = [
  { q: "Bepul sinab ko'rsa bo'ladimi?", a: "Ha. Google orqali birinchi marta kirganingizda 7 kunlik bepul sinov muddati ochiladi — to'lovsiz test yaratib, nashr qilishingiz mumkin." },
  { q: "To'lov qanday amalga oshiriladi?", a: "«Boshlash» ni bosing: ko'rsatilgan kartaga aynan tarif summasini o'tkazasiz va chek rasmini yuklaysiz. Chek odatda 1 soat ichida tekshiriladi, tasdiqlangach Premium 30 kunga ochiladi." },
  { q: "Muddat tugamasdan to'lasam nima bo'ladi?", a: "Yangi 30 kun qolgan kunlar ustiga qo'shiladi — hech narsa yo'qolmaydi." },
  { q: "Chekim rad etilsa nima bo'ladi?", a: "Sababi ko'rsatiladi — chekni tekshirib, qayta yuborishingiz mumkin." },
  { q: "Obuna tugasa testlarim o'chib ketadimi?", a: "Yo'q. Testlar va eski natijalar saqlanib qoladi, faqat yangi testni nashr qilish uchun obunani uzaytirish kerak." },
];

/** Pullik obuna faol bo'lganda — bayramona "Premium" kartasi */
function PremiumCard({ b, title }: { b: BillingInfo; title: string }) {
  const left = daysLeft(b.access_until);
  const pct = Math.min(100, Math.round((left / 30) * 100));
  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-bg p-6 shadow-md">
      <div aria-hidden className="gradient-aurora pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-70 blur-2xl" />
      <div className="relative flex items-start gap-4">
        <span className="gradient-aurora flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-md ring-4 ring-bg">
          <Crown className="h-7 w-7 text-warning drop-shadow" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-muted">Premium faol</p>
          <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">
            {fmtDate(b.access_until)} gacha
            {b.center && <> · O'quv markaz: <b className="text-ink">{b.center.name}</b></>}
          </p>
        </div>
        <Badge tone={left <= 3 ? "warning" : "success"} dot>{left} kun</Badge>
      </div>
      <div className="relative mt-5 h-2 overflow-hidden rounded-full bg-surface-100">
        <div className="gradient-aurora h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StatusCard({ b }: { b: BillingInfo }) {
  const source = b.center && b.center.until === b.access_until ? "center"
    : b.paid_until && b.paid_until === b.access_until ? "paid" : "trial";
  const title = source === "center" ? "O'quv markaz obunasi" : source === "paid" ? `${planInfo(b.plan).title} tarifi` : "Bepul sinov muddati";
  const left = daysLeft(b.access_until);
  if (!b.has_access)
    return <Card title="Obuna muddati tugagan" description="Testlarni yaratish va eski natijalarni ko'rish mumkin, lekin yangi testni nashr qilish uchun tarifni to'lang." />;
  if (source !== "trial") return <PremiumCard b={b} title={title} />;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
        <Badge tone={left <= 3 ? "warning" : "success"} dot>{left} kun qoldi</Badge>
      </div>
      <p className="mt-1 text-ink-muted">{fmtDate(b.access_until)} gacha faol.</p>
    </Card>
  );
}

const STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  pending: { label: "Tekshirilmoqda", tone: "warning" },
  approved: { label: "Tasdiqlandi", tone: "success" },
  rejected: { label: "Rad etildi", tone: "danger" },
};

function PendingCard({ p }: { p: Payment }) {
  return (
    <div className="rounded-xl border border-border bg-bg p-5">
      <div className="flex items-start gap-3">
        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-warning motion-safe:animate-pulse" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Chekingiz tekshirilmoqda</p>
          <p className="mt-0.5 text-sm text-ink-muted">Tasdiqlangach Premium avtomatik ochiladi. Odatda 1 soat ichida tekshiriladi.</p>
          <p className="mt-2 text-[13px] text-ink-subtle">
            {planInfo(p.plan).title} tarifi · {fmtSum(p.amount)} · {fmtDate(p.created_at)}{p.center_name ? ` · ${p.center_name}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

function RejectedCard({ p, onRetry }: { p: Payment; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-blush/30 p-5">
      <p className="font-semibold">Oxirgi chek qabul qilinmadi</p>
      <p className="mt-1 text-sm text-ink-muted">
        <b className="text-ink">Sabab:</b> {p.admin_note?.trim() || "To'lov topilmadi yoki summa mos kelmadi."}
      </p>
      <p className="mt-1 text-[13px] text-ink-subtle">{planInfo(p.plan).title} · {fmtSum(p.amount)} · {fmtDate(p.created_at)}</p>
      <Button className="mt-4" size="sm" onClick={onRetry}>Qayta yuborish</Button>
    </div>
  );
}

/** Tariflar: har bir kartada o'z tugmasi — bosilganda PayModal shu tarif bilan ochiladi */
function PlansSection({ b }: { b: BillingInfo }) {
  const plans = usePlans().data;
  const openPay = usePayModal(s => s.open);
  const current = b.paid_until && daysLeft(b.paid_until) > 0 ? b.plan : null;
  const cta = b.has_access && current ? "Uzaytirish" : "Boshlash";
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight">{b.has_access ? "Tariflar" : "Tarifni tanlang"}</h2>
      <p className="mt-0.5 text-sm text-ink-muted">Kartaga o'tkazma qiling va chekni yuklang — tasdiqlangach Premium 30 kunga ochiladi.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {PLANS.map(p => {
          const featured = current ? p.id === current : p.id === "teacher";
          return (
            <div key={p.id} className={`flex flex-col rounded-xl border bg-bg p-5 ${featured ? "border-ink shadow-md" : "border-border"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{p.title}</p>
                {current === p.id ? <Badge tone="success">Joriy tarif</Badge> : !current && p.id === "teacher" && <Badge>Ommabop</Badge>}
              </div>
              <p className="text-[13px] text-ink-muted">{p.text}</p>
              <p className="mt-4 text-[28px] font-semibold tracking-tight">{fmtSum(planPrice(p.id, plans, b))}<span className="text-sm font-normal text-ink-muted"> / 30 kun</span></p>
              <ul className="mt-3 flex-1 space-y-1.5 text-[13px] text-ink-muted">{p.features.map(f => <li key={f}>✓ {f}</li>)}</ul>
              <Button className="mt-5 w-full" variant={featured ? "primary" : "secondary"} onClick={() => openPay(p.id)}>
                {current === p.id ? cta : "Boshlash"}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight">Ko'p beriladigan savollar</h2>
      <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-bg">
        {FAQ.map(f => (
          <details key={f.q} className="group px-5 py-4">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-3">{f.q}<span className="text-ink-muted transition group-open:rotate-45">+</span></span>
            </summary>
            <p className="mt-2 text-sm text-ink-muted">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function HistoryCard() {
  const q = useQuery({ queryKey: ["billing", "payments"], queryFn: listPayments });
  const items = q.data ?? [];
  if (q.isLoading || items.length === 0) return null;
  return (
    <Card title="To'lovlar tarixi">
      <ul className="divide-y divide-border rounded-md border border-border">
        {items.slice(0, 10).map(p => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{planInfo(p.plan).title} · {fmtSum(p.amount)}</p>
              <p className="truncate text-[13px] text-ink-muted">
                {fmtDate(p.created_at)}{p.status === "rejected" && p.admin_note ? ` · ${p.admin_note}` : ""}
              </p>
            </div>
            <Badge tone={STATUS[p.status].tone} dot>{STATUS[p.status].label}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function MembersCard({ max }: { max: number }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const q = useQuery({ queryKey: ["billing", "members"], queryFn: listMembers });
  const add = useMutation({
    mutationFn: () => addMember(email.trim()),
    onSuccess: () => { setEmail(""); qc.invalidateQueries({ queryKey: ["billing", "members"] }); toast("O'qituvchi qo'shildi", "success"); },
    onError: e => toast(errMsg(e), "error"),
  });
  const del = useMutation({
    mutationFn: (id: number) => removeMember(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["billing", "members"] }),
    onError: e => toast(errMsg(e), "error"),
  });
  const members = q.data ?? [];

  return (
    <Card title={`O'qituvchilar (${members.length}/${max})`} description="Qo'shilgan o'qituvchi shu email bilan Google orqali kirib, markaz obunasida test nashr qila oladi.">
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (email.trim()) add.mutate(); }}>
        <Input type="email" placeholder="oqituvchi@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
        <Button type="submit" loading={add.isPending} disabled={!email.trim() || members.length >= max}>Qo'shish</Button>
      </form>
      {members.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-md border border-border">
          {members.map(m => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{m.full_name || m.email}</p>
                {m.full_name && <p className="truncate text-[13px] text-ink-muted">{m.email}</p>}
              </div>
              <Button size="sm" variant="ghost" loading={del.isPending && del.variables === m.id} onClick={() => del.mutate(m.id)}>Chiqarish</Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function BillingPage() {
  const { query: q, isSuper } = usePremium();
  const openPay = usePayModal(s => s.open);
  if (isSuper) return <ErrorBox>Superadmin uchun tarif sahifasi yo'q.</ErrorBox>;
  if (q.isLoading || q.isPending) return <FullPageSpinner />;
  if (q.error || !q.data) return <ErrorBox>{errMsg(q.error)}</ErrorBox>;
  const b = q.data;
  const lastRejected = !b.pending_payment && b.last_payment?.status === "rejected" ? b.last_payment : null;
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="text-[28px] font-semibold tracking-tight">Obuna va to'lovlar</h1>
      <StatusCard b={b} />
      {b.pending_payment && <PendingCard p={b.pending_payment} />}
      {lastRejected && <RejectedCard p={lastRejected} onRetry={() => openPay(lastRejected.plan)} />}
      {!b.pending_payment && <PlansSection b={b} />}
      {b.is_center_owner && <MembersCard max={b.max_teachers} />}
      <HistoryCard />
      <FaqSection />
    </div>
  );
}
