import { useQuery } from "@tanstack/react-query";
import { Fragment, useMemo, useState } from "react";
import { getAnalytics } from "../api/admin";
import { errMsg } from "../api/errors";
import type { QuestionStat } from "../api/types";
import { fmtDuration } from "../lib/format";
import { usePayModal } from "../stores/payModal";
import { BarChart, fmtPct } from "./charts";
import Crown from "./Crown";
import { Badge, Button, EmptyState, ErrorBox, Spinner, Stat } from "./ui";

type SortKey = "order" | "correct_rate" | "skip_rate" | "avg_time_sec" | "discrimination";
const HIST_LABELS = Array.from({ length: 10 }, (_, i) => `${i * 10}–${i * 10 + 10}`);
const rate = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function FlagBadge({ flag }: { flag: QuestionStat["flag"] }) {
  if (flag === "suspicious_key") return <Badge tone="danger">⚠ To'g'ri javob kaliti xato bo'lishi mumkin</Badge>;
  if (flag === "hard") return <Badge tone="peach">Qiyin</Badge>;
  if (flag === "easy") return <Badge tone="mint">Oson</Badge>;
  return null;
}

export default function ExamAnalytics({ examId }: { examId: number }) {
  const q = useQuery({ queryKey: ["analytics", examId], queryFn: () => getAnalytics(examId) });
  const openPay = usePayModal(s => s.open);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "order", desc: false });
  const [open, setOpen] = useState<number | null>(null);

  const questions = useMemo(() => {
    const list = [...(q.data?.questions ?? [])];
    const val = (x: QuestionStat) => (x[sort.key] ?? -1) as number;
    list.sort((a, b) => (sort.desc ? val(b) - val(a) : val(a) - val(b)));
    return list;
  }, [q.data, sort]);

  if (q.isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (q.isError) return <ErrorBox>{errMsg(q.error)}</ErrorBox>;
  const a = q.data!;
  const s = a.summary;
  if (!s.submitted) return <EmptyState title="Tahlil uchun natija yo'q" text="Kamida bitta o'quvchi testni topshirgach, tahlil shu yerda paydo bo'ladi." />;

  const th = (key: SortKey, label: string) => (
    <th className="px-3 py-3 font-medium">
      <button type="button" className={`inline-flex items-center gap-1 hover:text-ink ${sort.key === key ? "text-ink" : ""}`}
        onClick={() => setSort(p => ({ key, desc: p.key === key ? !p.desc : key !== "order" }))}>
        {label}{sort.key === key && <span aria-hidden>{sort.desc ? "↓" : "↑"}</span>}
      </button>
    </th>
  );
  const suspicious = (a.questions ?? []).filter(x => x.flag === "suspicious_key").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Topshirgan" value={s.submitted} />
        <Stat label="O'rtacha" value={fmtPct(s.avg_percent)} hint={`median ${fmtPct(s.median_percent)}`} />
        <Stat label="Eng past / eng yuqori" value={`${fmtPct(s.min_percent)} / ${fmtPct(s.max_percent)}`} />
        <Stat label="O'rtacha vaqt" value={s.avg_time_sec === null ? "—" : fmtDuration(s.avg_time_sec)} />
      </div>

      <section className="rounded-xl border border-border p-5">
        <h3 className="font-semibold">Natijalar taqsimoti</h3>
        <p className="text-[13px] text-ink-muted">Har bir oraliqda nechta o'quvchi (foiz bo'yicha)</p>
        <div className="mt-4"><BarChart data={s.histogram.map((v, i) => ({ label: HIST_LABELS[i], value: v, hint: `${HIST_LABELS[i]}%: ${v} ta` }))} /></div>
      </section>

      {a.locked ? (
        <div className="relative overflow-hidden rounded-xl border border-border p-6 text-center">
          <div aria-hidden className="gradient-aurora pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <Crown className="mx-auto h-8 w-8 text-warning" />
            <p className="mt-3 font-semibold">To'liq tahlil obuna bilan ochiladi</p>
            <p className="mt-1 text-sm text-ink-muted">Har bir savol bo'yicha to'g'ri javob ulushi, shubhali kalitlar va guruhlar solishtiruvi.</p>
            <Button className="mt-4" onClick={() => openPay()}>To'lash</Button>
          </div>
        </div>
      ) : (
        <>
          {suspicious > 0 && (
            <div className="rounded-md border border-border bg-blush/40 px-4 py-3 text-sm">
              <b>{suspicious} ta savolda</b> to'g'ri javob kaliti xato bo'lishi mumkin: kuchli o'quvchilar boshqa variantni ko'proq tanlagan. Tekshirib chiqing.
            </div>
          )}

          <section className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="text-left text-[13px] text-ink-muted">
                  {th("order", "#")}
                  <th className="px-3 py-3 font-medium">Savol</th>
                  {th("correct_rate", "To'g'ri")}
                  {th("skip_rate", "O'tkazilgan")}
                  {th("avg_time_sec", "Vaqt")}
                  {th("discrimination", "Ajratish")}
                </tr>
              </thead>
              <tbody>
                {questions.map(x => {
                  const isOpen = open === x.question_id;
                  const total = x.options.reduce((n, o) => n + o.chosen, 0);
                  return (
                    <Fragment key={x.question_id}>
                      <tr className="cursor-pointer border-t border-border hover:bg-surface-100" onClick={() => setOpen(isOpen ? null : x.question_id)}>
                        <td className="px-3 py-3 font-mono text-xs text-ink-subtle">{x.order}</td>
                        <td className="max-w-md px-3 py-3">
                          <p className="line-clamp-2">{x.text}</p>
                          {x.flag && <div className="mt-1"><FlagBadge flag={x.flag} /></div>}
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums">{rate(x.correct_rate)}</td>
                        <td className="px-3 py-3 tabular-nums text-ink-muted">{rate(x.skip_rate)}</td>
                        <td className="px-3 py-3 tabular-nums text-ink-muted">{x.avg_time_sec === null ? "—" : `${Math.round(x.avg_time_sec)} s`}</td>
                        <td className="px-3 py-3 tabular-nums text-ink-muted" title="Kuchli va kuchsiz o'quvchilarni qanchalik ajratadi (−1…1)">
                          {x.discrimination === null ? "—" : x.discrimination.toFixed(2)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-surface-100/60">
                          <td />
                          <td colSpan={5} className="px-3 pb-4 pt-1">
                            <ul className="space-y-1.5">
                              {x.options.map(o => {
                                const pct = total ? (o.chosen / total) * 100 : 0;
                                return (
                                  <li key={o.option_id} className="grid grid-cols-[1fr_160px_56px] items-center gap-3">
                                    <span className={o.is_correct ? "font-semibold" : ""}>{o.is_correct && "✓ "}{o.text}</span>
                                    <span className="h-2 overflow-hidden rounded-full bg-surface-200">
                                      <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: o.is_correct ? "var(--success)" : "var(--ink-subtle)" }} />
                                    </span>
                                    <span className="text-right text-[13px] tabular-nums text-ink-muted">{o.chosen} ta</span>
                                  </li>
                                );
                              })}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </section>

          {(a.groups?.length ?? 0) > 1 && (
            <section className="rounded-xl border border-border p-5">
              <h3 className="font-semibold">Guruhlar bo'yicha o'rtacha</h3>
              <div className="mt-4">
                <BarChart max={100} valueLabel={v => `${Math.round(v)}%`}
                  data={a.groups!.map(g => ({ label: g.group || "—", value: g.avg_percent, hint: `${g.group || "—"}: ${g.submitted} ta topshirgan` }))} />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
