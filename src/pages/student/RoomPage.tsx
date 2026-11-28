import { useEffect, useRef, useState } from "react";
import { joinRoom, joinRoomAsStudent, searchRoster } from "../../api/student";
import type { RosterStudent } from "../../api/types";
import { toApiError } from "../../api/errors";
import StudentShell from "../../components/StudentShell";
import { Badge, Button, ErrorBox, Input, Spinner } from "../../components/ui";
import { fmtMinutes } from "../../lib/format";
import { decodeGoogleCredential, GOOGLE_CLIENT_ID, loadGsi } from "../../lib/google";
import { useAttempt } from "../../stores/attempt";
import { refreshState } from "./routing";

/** Join xatolari: ikki oqim uchun umumiy */
function joinError(e: unknown) {
  const err = toApiError(e);
  if (err.code === "ROOM_FULL") return "Joy qolmadi";
  if (err.code === "EXAM_NOT_OPEN") return "Test hali ochilmagan yoki yopilgan";
  if (err.code === "STUDENT_ALREADY_JOINED") return "Siz allaqachon kirgansiz, o'qituvchiga murojaat qiling";
  if (err.code === "STUDENT_NOT_IN_EXAM") return "Bu o'quvchi bu testda yo'q";
  if (err.status === 429) return `Biroz kuting${err.details?.retry_after_seconds ? ` (${err.details.retry_after_seconds} s)` : ""}`;
  return err.message;
}

export default function RoomPage({ code }: { code: string }) {
  const room = useAttempt(s => s.room);
  return (
    <StudentShell>
      {room && (
        <div className="mb-7">
          <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">{room.title}</h1>
          {room.description && <p className="mt-2 whitespace-pre-line text-ink-muted">{room.description}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge>{room.questions_count} ta savol</Badge>
            <Badge>{fmtMinutes(room.estimated_time_sec)}</Badge>
            {room.proctoring?.camera && <Badge tone="lilac">Kamera kerak</Badge>}
            {room.proctoring?.microphone && <Badge tone="sky">Mikrofon kerak</Badge>}
            {room.proctoring?.fullscreen && <Badge tone="peach">To'liq ekran</Badge>}
          </div>
        </div>
      )}
      {room?.roster_mode === "required" ? <RosterJoin code={code} /> : <GoogleJoin code={code} />}
    </StudentShell>
  );
}

/** roster_mode=required: ro'yxatdan o'zini topadi va tasdiqlaydi */
function RosterJoin({ code }: { code: string }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<RosterStudent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<RosterStudent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setItems(null); setLoading(false); return; }
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      searchRoster(code, term)
        .then(r => alive && setItems(r))
        .catch(e => alive && setError(joinError(e)))
        .finally(() => alive && setLoading(false));
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [q, code]);

  async function join() {
    if (!picked) return;
    setError(""); setBusy(true);
    try {
      const r = await joinRoomAsStudent(code, picked.id);
      useAttempt.getState().setToken(r.participant_token);
      await refreshState();
    } catch (e) {
      setError(joinError(e));
      setBusy(false);
    }
  }

  if (picked) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-border p-5 text-center">
          <p className="text-ink-muted">Siz</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{picked.full_name}{picked.group && <span className="text-ink-muted"> ({picked.group})</span>}</p>
          <p className="mt-1 text-ink-muted">misiz?</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => { setPicked(null); setError(""); }}>Yo'q, boshqa</Button>
          <Button className="flex-1" loading={busy} onClick={join}>Ha, men</Button>
        </div>
        <ErrorBox>{error}</ErrorBox>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Ism familiyangizni yozing</span>
        <Input autoFocus value={q} onChange={e => { setQ(e.target.value); setError(""); }} placeholder="Masalan: Aliyev" autoComplete="off" />
      </label>
      {q.trim().length > 0 && q.trim().length < 2 && <p className="text-[13px] text-ink-subtle">Kamida 2 harf yozing</p>}
      {loading && <div className="flex justify-center py-3"><Spinner className="h-5 w-5" /></div>}
      {!loading && items && (items.length ? (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {items.map(s => (
            <li key={s.id}>
              <button type="button" onClick={() => setPicked(s)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-surface-100">
                <span className="font-medium">{s.full_name}</span>
                {s.group && <span className="text-[13px] text-ink-muted">{s.group}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-center text-sm text-ink-muted">Topilmadi. Ismingiz ro'yxatda bo'lmasa, o'qituvchingizga murojaat qiling.</p>)}
      <ErrorBox>{error}</ErrorBox>
    </div>
  );
}

function GoogleJoin({ code }: { code: string }) {
  const btnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;

    async function onCredential(resp: GoogleCredentialResponse) {
      setError("");
      let name = "";
      try { name = decodeGoogleCredential(resp.credential).name; } catch { /* pastda tekshiriladi */ }
      if (name.length < 2) { setError("Google hisobingizda ism topilmadi. Boshqa hisob bilan urinib ko'ring."); return; }
      setBusy(true);
      try {
        const r = await joinRoom(code, name.slice(0, 120), "", resp.credential);
        useAttempt.getState().setToken(r.participant_token);
        await refreshState();
      } catch (e) {
        setError(joinError(e));
      } finally {
        if (alive) setBusy(false);
      }
    }

    loadGsi()
      .then(() => {
        if (!alive || !btnRef.current || !window.google) return;
        const gid = window.google.accounts.id;
        gid.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, ux_mode: "popup" });
        gid.renderButton(btnRef.current, {
          theme: "outline", size: "large", text: "continue_with", shape: "pill", logo_alignment: "center",
          width: Math.min(btnRef.current.offsetWidth || 320, 400),
        });
        setReady(true);
      })
      .catch(e => alive && setError(e.message));

    return () => { alive = false; };
  }, [code]);

  return (
    <>
      <div className="space-y-4">
        <div className="relative flex min-h-11 justify-center pt-2">
          <div ref={btnRef} className={`flex w-full justify-center ${busy ? "pointer-events-none opacity-50" : ""}`} />
          {(!ready || busy) && (
            <div className="absolute inset-0 flex items-center justify-center"><Spinner /></div>
          )}
        </div>
        <p className="text-center text-[12px] text-ink-subtle">Ism familiyangiz Google hisobingizdan olinadi.</p>
        <ErrorBox>{error}</ErrorBox>
      </div>
    </>
  );
}
