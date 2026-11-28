/**
 * Yengil grafiklar (kutubxonasiz). Foizli qiymatlar uchun: o'q doim 0–100.
 * Ranglar: asosiy qator — ink, qo'shimcha qatorlar SERIES palitrasidan (bir-biridan farq qiladigan, oq fonda o'qiladigan).
 */
import type { ReactNode } from "react";

export const SERIES = ["var(--ink)", "#3b6fe0", "#d9722e", "#1f9a68", "#a24ccf", "#b8901a"];
const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v)}%`);

/** Oddiy ustunli grafik. `max` berilmasa eng katta qiymat bo'yicha. */
export function BarChart({ data, max, height = 160, valueLabel = v => String(v), tone }:
  { data: { label: ReactNode; value: number | null; hint?: string }[]; max?: number; height?: number; valueLabel?: (v: number) => string; tone?: (i: number) => string }) {
  const top = max ?? Math.max(1, ...data.map(d => d.value ?? 0));
  return (
    <div className="flex items-end gap-1.5 sm:gap-2" style={{ height: height + 40 }}>
      {data.map((d, i) => {
        const h = d.value ? Math.max(2, (d.value / top) * height) : 0;
        return (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={d.hint}>
            <span className="text-[11px] tabular-nums text-ink-muted">{d.value === null ? "—" : valueLabel(d.value)}</span>
            <div className="w-full rounded-t-[4px]" style={{ height: h, background: tone?.(i) ?? "var(--ink)" }} />
            <span className="w-full truncate text-center text-[11px] text-ink-subtle">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Guruhlangan ustunlar: har bir kategoriya (test) uchun har bir qator (guruh) bitta ustun. Qiymatlar — foiz. */
export function GroupedBarChart({ categories, series, height = 180 }:
  { categories: string[]; series: { name: string; values: (number | null)[] }[]; height?: number }) {
  return (
    <div>
      <Legend items={series.map((s, i) => ({ name: s.name, color: SERIES[i % SERIES.length] }))} />
      <div className="mt-3 overflow-x-auto">
        <div className="flex items-end gap-4" style={{ height: height + 44, minWidth: categories.length * Math.max(48, series.length * 18) }}>
          {categories.map((c, ci) => (
            <div key={ci} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex w-full items-end justify-center gap-[3px]" style={{ height: height + 16 }}>
                {series.map((s, si) => {
                  const v = s.values[ci];
                  return (
                    <div key={si} className="flex max-w-6 flex-1 flex-col items-center justify-end" title={`${s.name}: ${fmtPct(v)}`}>
                      <div className="w-full rounded-t-[3px]" style={{ height: v ? Math.max(2, (v / 100) * height) : 0, background: SERIES[si % SERIES.length] }} />
                    </div>
                  );
                })}
              </div>
              <span className="w-full truncate text-center text-[11px] text-ink-subtle" title={c}>{c}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Chiziqli grafik (foiz, 0–100). Bo'sh qiymatlar chiziqni uzadi. */
export function LineChart({ labels, series, height = 220 }:
  { labels: string[]; series: { name: string; values: (number | null)[]; dashed?: boolean }[]; height?: number }) {
  const W = 640, H = height, L = 34, R = 12, T = 12, B = 28;
  const n = labels.length;
  const x = (i: number) => L + (n <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const step = Math.max(1, Math.ceil(n / 8));
  return (
    <div>
      {series.length > 1 && <Legend items={series.map((s, i) => ({ name: s.name, color: SERIES[i % SERIES.length], dashed: s.dashed }))} />}
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label="Dinamika grafigi">
        {[0, 25, 50, 75, 100].map(t => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border)" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-subtle)">{t}</text>
          </g>
        ))}
        {labels.map((l, i) => i % step === 0 && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-subtle)">{l}</text>
        ))}
        {series.map((s, si) => {
          const color = SERIES[si % SERIES.length];
          const segs: string[] = [];
          let cur = "";
          s.values.forEach((v, i) => {
            if (v === null) { if (cur) segs.push(cur); cur = ""; return; }
            cur += `${cur ? "L" : "M"}${x(i)},${y(v)}`;
          });
          if (cur) segs.push(cur);
          return (
            <g key={si}>
              {segs.map((d, k) => <path key={k} d={d} fill="none" stroke={color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" />)}
              {s.values.map((v, i) => v !== null && (
                <circle key={i} cx={x(i)} cy={y(v)} r={s.dashed ? 2.5 : 3.5} fill={s.dashed ? color : "var(--bg)"} stroke={color} strokeWidth={2}>
                  <title>{`${labels[i]} · ${s.name}: ${fmtPct(v)}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-muted">
      {items.map(i => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-4 rounded-sm" style={i.dashed ? { borderTop: `2px dashed ${i.color}`, height: 0 } : { background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

/** Trend strelkasi: musbat ↑ yashil, manfiy ↓ qizil, null — ko'rsatilmaydi */
export function Trend({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  const up = value >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-sm font-semibold tabular-nums ${up ? "text-success" : "text-danger"}`}>
      {up ? "↑" : "↓"} {Math.abs(value).toFixed(1)}%
    </span>
  );
}

export { fmtPct };
