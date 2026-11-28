import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  archiveStudent, createGroup, createStudent, deleteGroup, downloadImportTemplate, importStudents, listGroups, listStudents,
  patchStudent, regenerateCode, renameGroup, unlinkParent,
} from "../../api/admin";
import { errMsg, isCode } from "../../api/errors";
import type { Group, ImportResult, ParentContact, Student } from "../../api/types";
import { BotCard, CodeCopy, PhoneChips } from "../../components/roster";
import { toast } from "../../components/toast";
import { Badge, Button, ConfirmModal, EmptyState, ErrorBox, FullPageSpinner, Hint, Input, Label, Menu, Modal, Spinner } from "../../components/ui";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export default function GroupsPage() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const groupsQ = useQuery({ queryKey: ["groups"], queryFn: listGroups });
  const groups = groupsQ.data ?? [];
  const selectedId = Number(params.get("g")) || groups[0]?.id || 0;
  const selected = groups.find(g => g.id === selectedId) ?? null;
  const select = (id: number) => setParams(id ? { g: String(id) } : {}, { replace: true });

  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<Group | null>(null);
  const [toDelete, setToDelete] = useState<Group | null>(null);

  const create = useMutation({
    mutationFn: () => createGroup(newName.trim()),
    onSuccess: g => { setNewName(""); qc.invalidateQueries({ queryKey: ["groups"] }); select(g.id); },
    onError: e => toast(errMsg(e), "error"),
  });
  const del = useMutation({
    mutationFn: (g: Group) => deleteGroup(g.id),
    onSuccess: () => { setToDelete(null); qc.invalidateQueries({ queryKey: ["groups"] }); select(0); toast("Guruh o'chirildi", "success"); },
    onError: e => { setToDelete(null); toast(isCode(e, "GROUP_IN_USE") ? "Guruh testga biriktirilgan, o'chirib bo'lmaydi." : errMsg(e), "error"); },
  });

  if (groupsQ.isLoading) return <FullPageSpinner />;
  if (groupsQ.isError) return <ErrorBox>{errMsg(groupsQ.error)}</ErrorBox>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-[34px] tracking-tight">Guruhlar va o'quvchilar</h1>
          <p className="mt-1 text-ink-muted">Natijani ota-onaga yuborish uchun o'quvchilarni ism familiya va ota-ona telefoni bilan kiriting.</p>
        </div>
        {groups.length >= 2 && <Link to="/admin/groups/compare" className="text-sm font-medium underline underline-offset-2">Guruhlarni solishtirish →</Link>}
      </header>

      <BotCard />

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-3">
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (newName.trim()) create.mutate(); }}>
            <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Yangi guruh, masalan 9-A" maxLength={100} />
            <Button type="submit" variant="secondary" loading={create.isPending} disabled={!newName.trim()}>+</Button>
          </form>
          {groups.length === 0 ? (
            <p className="px-1 text-sm text-ink-muted">Hali guruh yo'q. Birinchi guruhni yarating.</p>
          ) : (
            <ul className="space-y-1">
              {groups.map(g => (
                <li key={g.id} className={`flex items-center gap-1 rounded-lg pr-1 transition ${g.id === selectedId ? "bg-surface-100" : "hover:bg-surface-100"}`}>
                  <button type="button" onClick={() => select(g.id)} className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2.5 text-left">
                    <span className={`truncate text-sm ${g.id === selectedId ? "font-semibold" : ""}`}>{g.name}</span>
                    <span className="text-[13px] text-ink-subtle tabular-nums">{g.students_count}</span>
                  </button>
                  <Menu items={[
                    { label: "Nomini o'zgartirish", onClick: () => setRenaming(g) },
                    { label: "Dinamika", onClick: () => nav(`/admin/groups/${g.id}/progress`) },
                    { label: "O'chirish", onClick: () => setToDelete(g), danger: true },
                  ]} />
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="min-w-0">
          {selected ? <StudentsPanel key={selected.id} group={selected} /> : groups.length > 0 && <EmptyState title="Guruhni tanlang" />}
        </section>
      </div>

      {renaming && <RenameModal group={renaming} onClose={() => setRenaming(null)} />}
      <ConfirmModal open={!!toDelete} onClose={() => setToDelete(null)} danger title="Guruhni o'chirish"
        text={<>«{toDelete?.name}» guruhi va undagi o'quvchilar o'chiriladi. Testga biriktirilgan guruhni o'chirib bo'lmaydi.</>}
        confirmText="O'chirish" loading={del.isPending} onConfirm={() => toDelete && del.mutate(toDelete)} />
    </div>
  );
}

function RenameModal({ group, onClose }: { group: Group; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(group.name);
  const m = useMutation({
    mutationFn: () => renameGroup(group.id, name.trim()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["groups"] }); onClose(); },
    onError: e => toast(errMsg(e), "error"),
  });
  return (
    <Modal open onClose={onClose} title="Guruh nomi"
      footer={<><Button variant="secondary" onClick={onClose}>Bekor qilish</Button><Button loading={m.isPending} disabled={!name.trim()} onClick={() => m.mutate()}>Saqlash</Button></>}>
      <Input autoFocus value={name} maxLength={100} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && name.trim() && m.mutate()} />
    </Modal>
  );
}

function StudentsPanel({ group }: { group: Group }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const key = ["groups", group.id, "students"];
  const q = useQuery({ queryKey: key, queryFn: () => listStudents(group.id) });
  const [editing, setEditing] = useState<Student | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [toArchive, setToArchive] = useState<Student | null>(null);
  const [toUnlink, setToUnlink] = useState<{ student: Student; parent: ParentContact } | null>(null);
  const [filter, setFilter] = useState("");

  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["groups"] }); };
  const archive = useMutation({
    mutationFn: (s: Student) => archiveStudent(s.id),
    onSuccess: () => { setToArchive(null); refresh(); toast("O'quvchi arxivlandi", "success"); },
    onError: e => { setToArchive(null); toast(errMsg(e), "error"); },
  });
  const regen = useMutation({
    mutationFn: (s: Student) => regenerateCode(s.id),
    onSuccess: s => { refresh(); toast(`Yangi kod: ${s.parent_code}`, "success"); },
    onError: e => toast(errMsg(e), "error"),
  });
  const unlink = useMutation({
    mutationFn: (p: ParentContact) => unlinkParent(p.id),
    onSuccess: () => { setToUnlink(null); refresh(); toast("Ota-ona uzildi", "success"); },
    onError: e => { setToUnlink(null); toast(errMsg(e), "error"); },
  });

  const rows = (q.data ?? []).filter(s => !filter.trim() || s.full_name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{group.name}</h2>
        <div className="flex flex-wrap gap-2">
          <Link to={`/admin/groups/${group.id}/progress`}><Button variant="ghost" size="sm">Dinamika</Button></Link>
          <Button variant="secondary" size="sm" onClick={() => setImporting(true)}>Excel'dan yuklash</Button>
          <Button size="sm" onClick={() => setEditing("new")}>+ O'quvchi</Button>
        </div>
      </div>

      {q.isLoading ? <div className="flex justify-center py-12"><Spinner /></div>
        : q.isError ? <ErrorBox>{errMsg(q.error)}</ErrorBox>
        : !q.data!.length ? (
          <EmptyState title="Guruhda o'quvchi yo'q" text="O'quvchini qo'lda qo'shing yoki Excel shablon orqali bir yo'la yuklang."
            action={<Button variant="secondary" onClick={() => setImporting(true)}>Excel'dan yuklash</Button>} />
        ) : (
          <>
            {q.data!.length > 8 && <Input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Ism bo'yicha qidirish" className="max-w-xs" />}
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-ink-muted">
                    <th className="px-4 py-3 font-medium">Ism</th>
                    <th className="px-4 py-3 font-medium">Ota-ona telefonlari</th>
                    <th className="px-4 py-3 font-medium">Telegram</th>
                    <th className="px-4 py-3 font-medium">Kod</th>
                    <th className="w-10 px-2 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(s => (
                    <tr key={s.id} className="border-t border-border align-top hover:bg-surface-100">
                      <td className="px-4 py-3">
                        <Link to={`/admin/students/${s.id}`} className="font-medium hover:underline">{s.full_name}</Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px]">
                        {s.parents.length ? s.parents.map(p => <div key={p.id}>{p.phone}</div>) : <span className="font-sans text-ink-subtle">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {s.parents.length === 0 && <Badge>Ulanmagan</Badge>}
                          {s.parents.map(p => p.linked ? (
                            <div key={p.id} className="flex items-center gap-2">
                              <Badge tone="success" dot>Ulangan{p.telegram_username ? ` (@${p.telegram_username})` : ""}</Badge>
                              <button type="button" className="text-[13px] text-ink-muted underline-offset-2 hover:text-danger hover:underline"
                                onClick={() => setToUnlink({ student: s, parent: p })}>Uzish</button>
                            </div>
                          ) : <div key={p.id}><Badge>Ulanmagan</Badge></div>)}
                        </div>
                      </td>
                      <td className="px-4 py-3"><CodeCopy code={s.parent_code} size="sm" /></td>
                      <td className="px-2 py-2.5">
                        <Menu items={[
                          { label: "Tahrirlash", onClick: () => setEditing(s) },
                          { label: "Yangi kod", onClick: () => regen.mutate(s) },
                          { label: "Dinamika", onClick: () => nav(`/admin/students/${s.id}`) },
                          { label: "Arxivlash", onClick: () => setToArchive(s), danger: true },
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[13px] text-ink-muted">
              Raqami ro'yxatda bo'lmagan ota-onaga o'quvchining <b>kodini</b> bering: u botga shu kodni yozib ulanadi.
            </p>
          </>
        )}

      {editing && <StudentModal group={group} student={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {importing && <ImportModal group={group} onClose={() => setImporting(false)} onDone={refresh} />}
      <ConfirmModal open={!!toArchive} onClose={() => setToArchive(null)} danger title="O'quvchini arxivlash"
        text={<>«{toArchive?.full_name}» ro'yxatdan olinadi. Avvalgi natijalari saqlanib qoladi.</>}
        confirmText="Arxivlash" loading={archive.isPending} onConfirm={() => toArchive && archive.mutate(toArchive)} />
      <ConfirmModal open={!!toUnlink} onClose={() => setToUnlink(null)} danger title="Ota-onani uzish"
        text={<>{toUnlink?.parent.phone} raqamli ota-ona endi «{toUnlink?.student.full_name}» natijalarini olmaydi. Qayta ulanish uchun botga yana kirishi kerak.</>}
        confirmText="Uzish" loading={unlink.isPending} onConfirm={() => toUnlink && unlink.mutate(toUnlink.parent)} />
    </div>
  );
}

function StudentModal({ group, student, onClose, onSaved }:
  { group: Group; student: Student | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(student?.full_name ?? "");
  const [phones, setPhones] = useState<string[]>(student?.parents.map(p => p.phone) ?? []);
  const [error, setError] = useState("");
  const linked = student?.parents.filter(p => p.linked).map(p => p.phone) ?? [];
  const m = useMutation({
    mutationFn: () => student
      ? patchStudent(student.id, { full_name: name.trim(), parent_phones: phones })
      : createStudent(group.id, { full_name: name.trim(), parent_phones: phones }),
    onSuccess: () => { onSaved(); toast(student ? "Saqlandi" : "O'quvchi qo'shildi", "success"); onClose(); },
    onError: e => setError(errMsg(e)),
  });
  return (
    <Modal open onClose={onClose} title={student ? "O'quvchini tahrirlash" : `Yangi o'quvchi · ${group.name}`}
      footer={<><Button variant="secondary" onClick={onClose}>Bekor qilish</Button>
        <Button loading={m.isPending} disabled={name.trim().length < 2} onClick={() => { setError(""); m.mutate(); }}>Saqlash</Button></>}>
      <div className="space-y-4">
        <label className="block"><Label>Ism familiya</Label><Input autoFocus value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="Aliyev Vali" /></label>
        <div>
          <Label hint="(ko'pi bilan 3 ta)">Ota-ona telefonlari</Label>
          <PhoneChips value={phones} onChange={setPhones} />
          <Hint>Raqamni yozib Enter bosing. Format erkin: 901234567 yoki +998 90 123-45-67.</Hint>
          {linked.some(p => !phones.includes(p)) && (
            <Hint>Telegram'ga ulangan raqam bu yerdan o'chmaydi: uni jadvaldagi «Uzish» tugmasi bilan uzing.</Hint>
          )}
        </div>
        <ErrorBox>{error}</ErrorBox>
      </div>
    </Modal>
  );
}

function ImportModal({ group, onClose, onDone }: { group: Group; onClose: () => void; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [tplBusy, setTplBusy] = useState(false);
  useEffect(() => { setError(""); }, [file]);

  const m = useMutation({
    mutationFn: () => importStudents(group.id, file!),
    onSuccess: r => { setResult(r); onDone(); },
    onError: e => setError(errMsg(e)),
  });
  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) { setError("Faqat .xlsx fayl. Shablondan foydalaning."); return; }
    if (f.size > MAX_IMPORT_BYTES) { setError("Fayl 2 MB dan katta bo'lmasin."); return; }
    setResult(null); setFile(f);
  }
  async function template() {
    setTplBusy(true);
    try { await downloadImportTemplate(); } catch (e) { toast(errMsg(e), "error"); }
    setTplBusy(false);
  }

  return (
    <Modal open onClose={onClose} title={`Excel'dan yuklash · ${group.name}`}
      footer={result
        ? <Button onClick={onClose}>Tayyor</Button>
        : <><Button variant="secondary" onClick={onClose}>Bekor qilish</Button><Button loading={m.isPending} disabled={!file} onClick={() => m.mutate()}>Yuklash</Button></>}>
      {result ? (
        <div className="space-y-3">
          <p className="rounded-md bg-surface-100 px-4 py-3 text-sm">
            <b>{result.created}</b> ta qo'shildi, <b>{result.updated}</b> ta yangilandi
            {result.errors.length > 0 && <>, <b className="text-danger">{result.errors.length}</b> ta qatorda xato</>}.
          </p>
          {result.errors.length > 0 && (
            <ul className="max-h-60 space-y-1 overflow-auto rounded-md border border-border p-3 text-sm">
              {result.errors.map((e, i) => <li key={i}><span className="font-mono text-ink-muted">{e.row}-qator:</span> {e.message}</li>)}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
            <li>Shablonni yuklab oling va to'ldiring. Ustunlar: <b className="text-ink">Ism familiya | Ota-ona telefoni 1 | Ota-ona telefoni 2</b></li>
            <li>Faylni shu yerga yuklang (≤ 2 MB, ≤ 500 qator).</li>
            <li>Guruhda shu ismli o'quvchi bo'lsa, unga faqat yangi raqamlar qo'shiladi.</li>
          </ol>
          <Button variant="secondary" size="sm" loading={tplBusy} onClick={template}>Shablonni yuklab olish</Button>
          <button type="button" onClick={() => input.current?.click()}
            onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border-strong px-4 py-8 text-sm transition hover:border-ink">
            {file ? <><b>{file.name}</b><span className="text-ink-muted">{(file.size / 1024).toFixed(0)} KB · boshqasini tanlash</span></>
              : <><b>.xlsx faylni tanlang</b><span className="text-ink-muted">yoki shu yerga tashlang</span></>}
          </button>
          <input ref={input} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={e => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
    </Modal>
  );
}
