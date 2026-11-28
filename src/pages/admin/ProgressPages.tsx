import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { compareGroups, downloadStudentProgress, getGroupProgress, getStudentProgress, listGroups } from "../../api/admin";
import { errMsg, toApiError } from "../../api/errors";
import type { GroupExamRow, GroupsCompare } from "../../api/types";
import { fmtPct, GroupedBarChart, LineChart, SERIES, Trend } from "../../components/charts";
import { toast } from "../../components/toast";
import { Button, EmptyState, ErrorBox, FullPageSpinner, Input, Label, Stat } from "../../components/ui";
import { fmtDate } from "../../lib/format";

const shortDate = (d: string | null) => (d ? fmtDate(d).slice(0, 5) : "—");

/** 402 bo'lsa sahifa o'rniga qisqa xabar (to'lov modalini interceptor ochadi) */
function QueryError({ error }: { error: unknown }) {
  if (toApiError(error).status === 402)
    return <EmptyState title="Dinamika obuna bilan ochiladi" text="O'quvchi va guruh natijalari dinamikasi Premium imkoniyat." />;
  return <ErrorBox>{errMsg(error)}</ErrorBox>;
}

const back = <Link to="/admin/groups" className="text-[13px] text-ink-muted hover:text-ink">← Guruhlar</Link>;

// ---------------- O'quvchi dinamikasi ----------------
export function StudentProgressPage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ["progress", "student", id], queryFn: () => getStudentProgress(id!), retry: false });
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <FullPageSpinner />;
  if (q.isError) return <div className="space-y-4">{back}<QueryError error={q.error} /></div>;
  const p = q.data!;

  async function pdf() {
    setBusy(true);
    try { await downloadStudentProgress(p.student.id, p.student.full_name); }
    catch (e) { if (toApiError(e).status !== 402) toast(errMsg(e), "error"); }
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      {back}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">{p.student.full_name}</h1>
          <p className="mt-1 text-ink-muted">{p.student.group} · natijalar dinamikasi</p>
        </div>
        <Button variant="secondary" loading={busy} disabled={!p.points.length} onClick={pdf}>PDF</Button>
      </header>

      {!p.points.length ? <EmptyState title="Hali natija yo'q" text="O'quvchi ro'yxat orqali test topshirgach, dinamika shu yerda ko'rinadi." /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Testlar" value={p.points.length} />
            <Stat label="O'rtacha" value={fmtPct(p.avg_percent)} />
            {p.trend !== null && <Stat label="Trend" value={<Trend value={p.trend} />} hint="oxirgi natijalar oldingilarga nisbatan" />}
          </div>
          <section className="rounded-xl border border-border p-5">
            <LineChart labels={p.points.map(x => shortDate(x.date))}
              series={[
                { name: p.student.full_name, values: p.points.map(x => x.percent) },
                { name: "Guruh o'rtachasi", values: p.points.map(x => x.group_avg), dashed: true },
              ]} />
          </section>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-[13px] text-ink-muted">
                <th className="px-4 py-3 font-medium">Sana</th><th className="px-4 py-3 font-medium">Test</th>
                <th className="px-4 py-3 font-medium">Natija</th><th className="px-4 py-3 font-medium">Guruh o'rtachasi</th>
              </tr></thead>
              <tbody>
                {[...p.points].reverse().map(x => (
                  <tr key={x.exam_id} className="border-t border-border">
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">{fmtDate(x.date)}</td>
                    <td className="px-4 py-3"><Link to={`/admin/exams/${x.exam_id}/results`} className="hover:underline">{x.title}</Link></td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{fmtPct(x.percent)}</td>
                    <td className="px-4 py-3 tabular-nums text-ink-muted">{fmtPct(x.group_avg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Guruh dinamikasi ----------------
export function GroupProgressPage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ["progress", "group", id], queryFn: () => getGroupProgress(id!), retry: false });
  if (q.isLoading) return <FullPageSpinner />;
  if (q.isError) return <div className="space-y-4">{back}<QueryError error={q.error} /></div>;
  const g = q.data!;
  const overall = g.overall[0];
  const values = g.exams.map(e => e.results.find(r => r.group_id === g.group.id)?.avg_percent ?? null);

  return (
    <div className="space-y-6">
      {back}
      <header>
        <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">{g.group.name}</h1>
        <p className="mt-1 text-ink-muted">Guruh natijalari dinamikasi</p>
      </header>
      {!g.exams.length ? <EmptyState title="Hali test yo'q" text="Guruh biriktirilgan test topshirilgach, dinamika shu yerda ko'rinadi." /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Testlar" value={g.exams.length} />
            <Stat label="Umumiy o'rtacha" value={fmtPct(overall?.avg_percent)} />
          </div>
          <section className="rounded-xl border border-border p-5">
            <LineChart labels={g.exams.map(e => shortDate(e.date))} series={[{ name: g.group.name, values }]} />
          </section>
          <ExamsTable exams={g.exams} groups={[g.group]} />
        </>
      )}
    </div>
  );
}

function ExamsTable({ exams, groups }: { exams: GroupExamRow[]; groups: { id: number; name: string }[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <thead><tr className="text-left text-[13px] text-ink-muted">
          <th className="px-4 py-3 font-medium">Sana</th><th className="px-4 py-3 font-medium">Test</th>
          {groups.map(g => <th key={g.id} className="px-4 py-3 font-medium">{g.name}</th>)}
        </tr></thead>
        <tbody>
          {[...exams].reverse().map(e => (
            <tr key={e.exam_id} className="border-t border-border">
              <td className="px-4 py-3 font-mono text-xs text-ink-muted">{fmtDate(e.date)}</td>
              <td className="px-4 py-3"><Link to={`/admin/exams/${e.exam_id}/results`} className="hover:underline">{e.title}</Link></td>
              {groups.map(g => {
                const r = e.results.find(x => x.group_id === g.id);
                return (
                  <td key={g.id} className="px-4 py-3 tabular-nums">
                    <span className="font-semibold">{fmtPct(r?.avg_percent)}</span>
                    {!!r?.submitted && <span className="ml-1 text-[12px] text-ink-subtle">· {r.submitted} ta</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------- Guruhlarni solishtirish ----------------
export function GroupsComparePage() {
  const groupsQ = useQuery({ queryKey: ["groups"], queryFn: listGroups });
  const [ids, setIds] = useState<number[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const valid = ids.length >= 2 && ids.length <= 6;
  const q = useQuery({
    queryKey: ["compare", [...ids].sort(), from, to],
    queryFn: () => compareGroups(ids, from, to),
    enabled: valid, retry: false,
  });

  if (groupsQ.isLoading) return <FullPageSpinner />;
  if (groupsQ.isError) return <ErrorBox>{errMsg(groupsQ.error)}</ErrorBox>;
  const groups = groupsQ.data!;
  const toggle = (id: number) => setIds(v => (v.includes(id) ? v.filter(x => x !== id) : v.length >= 6 ? v : [...v, id]));

  return (
    <div className="space-y-6">
      {back}
      <header>
        <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">Guruhlarni solishtirish</h1>
        <p className="mt-1 text-ink-muted">2 tadan 6 tagacha guruh tanlang.</p>
      </header>

      <div className="space-y-4 rounded-xl border border-border p-5">
        <div className="flex flex-wrap gap-2">
          {groups.map(g => {
            const i = ids.indexOf(g.id);
            return (
              <button key={g.id} type="button" onClick={() => toggle(g.id)} aria-pressed={i >= 0}
                disabled={i < 0 && ids.length >= 6}
                className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm transition disabled:opacity-45 ${i >= 0 ? "border-ink" : "border-border-strong hover:border-ink"}`}>
                {i >= 0 && <span className="h-2.5 w-2.5 rounded-full" style={{ background: SERIES[i % SERIES.length] }} />}
                {g.name}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="block"><Label hint="(ixtiyoriy)">Dan</Label><Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
          <label className="block"><Label hint="(ixtiyoriy)">Gacha</Label><Input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        </div>
      </div>

      {!valid ? <EmptyState title="Kamida 2 ta guruh tanlang" />
        : q.isLoading ? <FullPageSpinner />
        : q.isError ? <QueryError error={q.error} />
        : <CompareResult data={q.data!} order={ids} />}
    </div>
  );
}

function CompareResult({ data, order }: { data: GroupsCompare; order: number[] }) {
  // Ranglar tanlash tartibiga bog'liq — chiplar bilan bir xil
  const groups = order.map(id => data.groups.find(g => g.id === id)).filter(Boolean) as GroupsCompare["groups"];
  if (!data.exams.length) return <EmptyState title="Bu davrda umumiy test yo'q" text="Tanlangan guruhlar biriktirilgan testlar shu yerda solishtiriladi." />;
  const ranking = [...data.overall].sort((a, b) => (b.avg_percent ?? -1) - (a.avg_percent ?? -1));
  const name = (id: number) => data.groups.find(g => g.id === id)?.name ?? "—";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border p-5">
        <h3 className="font-semibold">Testlar bo'yicha o'rtacha natija</h3>
        <div className="mt-4">
          <GroupedBarChart categories={data.exams.map(e => e.title)}
            series={groups.map(g => ({ name: g.name, values: data.exams.map(e => e.results.find(r => r.group_id === g.id)?.avg_percent ?? null) }))} />
        </div>
      </section>
      <section className="rounded-xl border border-border p-5">
        <h3 className="font-semibold">Umumiy reyting</h3>
        <ol className="mt-3 divide-y divide-border">
          {ranking.map((o, i) => (
            <li key={o.group_id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="w-6 font-mono text-xs text-ink-subtle">{i + 1}</span>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: SERIES[order.indexOf(o.group_id) % SERIES.length] }} />
              <span className="flex-1 font-medium">{name(o.group_id)}</span>
              <span className="text-[13px] text-ink-muted">{o.exams} ta test</span>
              <span className="w-14 text-right font-semibold tabular-nums">{fmtPct(o.avg_percent)}</span>
            </li>
          ))}
        </ol>
      </section>
      <ExamsTable exams={data.exams} groups={groups} />
    </div>
  );
}
