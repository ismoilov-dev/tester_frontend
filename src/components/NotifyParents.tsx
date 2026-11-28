import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getNotifyStatus, notifyParents } from "../api/admin";
import { errMsg, isCode } from "../api/errors";
import type { Exam } from "../api/types";
import { CodeCopy, useBot } from "./roster";
import { toast } from "./toast";
import { Button, Modal } from "./ui";

const POLL_MS = 2500;
const POLL_LIMIT_MS = 2 * 60_000;

/** Tugma ko'rinish sharti: roster_mode=required + parent_notify + bot yoqilgan */
export function useCanNotify(exam: Exam) {
  const bot = useBot().data;
  return exam.roster_mode === "required" && !!exam.parent_notify && !!bot?.enabled;
}

/** «Ota-onalarga yuborish»: tasdiq, navbatga qo'yish, holatni pending=0 bo'lguncha kuzatish */
export default function NotifyParents({ exam }: { exam: Exam }) {
  const [confirm, setConfirm] = useState<null | "send" | "resend">(null);
  const [pollUntil, setPollUntil] = useState(0);
  const status = useQuery({
    queryKey: ["notify", exam.id],
    queryFn: () => getNotifyStatus(exam.id),
    refetchInterval: q => (pollUntil > Date.now() && (q.state.data?.pending ?? 1) > 0 ? POLL_MS : false),
  });
  // Muddat tugasa yoki pending=0 bo'lsa kuzatish to'xtaydi
  useEffect(() => {
    if (!pollUntil) return;
    const t = setTimeout(() => setPollUntil(0), Math.max(0, pollUntil - Date.now()));
    return () => clearTimeout(t);
  }, [pollUntil]);

  const send = useMutation({
    mutationFn: (resend: boolean) => notifyParents(exam.id, resend),
    onSuccess: r => {
      setConfirm(null);
      const parts = [`${r.queued} ta yuborishga navbatga qo'yildi`];
      if (r.already_sent) parts.push(`${r.already_sent} tasi avval yuborilgan`);
      if (r.no_parent) parts.push(`${r.no_parent} o'quvchining ota-onasi ulanmagan`);
      if (r.not_finished) parts.push(`${r.not_finished} tasi hali topshirmagan`);
      toast(parts.join(" · "), r.queued ? "success" : "info", 6000);
      setPollUntil(Date.now() + POLL_LIMIT_MS);
      status.refetch();
    },
    onError: e => {
      setConfirm(null);
      if (isCode(e, "SUBSCRIPTION_REQUIRED")) return; // to'lov modali interceptor'dan
      if (isCode(e, "PARENT_NOTIFY_OFF")) toast("Bu testda ota-onaga yuborish yoqilmagan.", "error");
      else if (isCode(e, "TELEGRAM_DISABLED")) toast("Telegram bot hozir o'chiq.", "error");
      else toast(errMsg(e), "error");
    },
  });

  const s = status.data;
  const anySent = !!s && s.sent + s.pending + s.failed + s.skipped > 0;
  const polling = pollUntil > Date.now() && (s?.pending ?? 0) > 0;

  return (
    <section className="rounded-xl border border-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Ota-onalarga natija</h3>
          <p className="text-[13px] text-ink-muted">Natija Telegram'ga ulangan ota-onalarga faqat siz bosganingizda yuboriladi.</p>
        </div>
        <div className="flex gap-2">
          {anySent && <Button variant="ghost" size="sm" disabled={send.isPending} onClick={() => setConfirm("resend")}>Qayta yuborish</Button>}
          <Button loading={send.isPending && confirm !== "resend"} onClick={() => setConfirm("send")}>📨 Ota-onalarga yuborish</Button>
        </div>
      </div>

      {anySent && s && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cell label="Yuborildi" value={s.sent} tone="text-success" />
          <Cell label="Kutilmoqda" value={s.pending} pulse={polling} />
          <Cell label="Xato" value={s.failed} tone={s.failed ? "text-danger" : undefined} />
          <Cell label="O'tkazildi" value={s.skipped} />
        </div>
      )}

      {!!s?.not_linked_students.length && (
        <details className="mt-4 rounded-lg bg-surface-100 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">
            {s.not_linked_students.length} ta o'quvchining ota-onasi botga ulanmagan
          </summary>
          <p className="mt-2 text-[13px] text-ink-muted">Ota-onaga o'quvchi kodini bering: u botga shu kodni yozib ulanadi.</p>
          <ul className="mt-2 divide-y divide-border">
            {s.not_linked_students.map(st => (
              <li key={st.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{st.full_name}</span>
                <CodeCopy code={st.parent_code} size="sm" />
              </li>
            ))}
          </ul>
        </details>
      )}

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm === "resend" ? "Hammaga qayta yuborish" : "Ota-onalarga yuborish"}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Bekor qilish</Button>
          <Button loading={send.isPending} onClick={() => send.mutate(confirm === "resend")}>Yuborish</Button>
        </>}>
        <p className="text-ink-muted">
          {confirm === "resend"
            ? "Natija avval yuborilganlarga ham yana bir marta yuboriladi."
            : "Natijalar Telegram'ga ulangan ota-onalarga yuboriladi. Hali topshirmaganlar yuborilmaydi. Avval yuborilganlarga takror ketmaydi."}
        </p>
      </Modal>
    </section>
  );
}

function Cell({ label, value, tone, pulse }: { label: string; value: number; tone?: string; pulse?: boolean }) {
  return (
    <div className="rounded-lg border border-border px-4 py-3">
      <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
        {pulse && <span className="h-2 w-2 animate-pulse rounded-full bg-warning" />}{label}
      </p>
      <p className={`mt-0.5 text-xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</p>
    </div>
  );
}
