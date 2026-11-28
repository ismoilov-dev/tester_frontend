import { adminApi } from "./client";
import type {
  BotInfo, ExamAnalytics, Group, GroupProgress, GroupsCompare, ImportResult, NotifyQueued, NotifyStatus, Student, StudentInput, StudentProgress,
  BillingInfo, CenterMember, Exam, ExamDetail, Feedback, FeedbackIn, Paginated, ParticipantDetail, Payment, Plan, PlansResponse, ParticipantRow, PublishResponse, Question, QuestionInput, TokenPair, User,
} from "./types";

export const googleLogin = (idToken: string) =>
  adminApi.post<TokenPair>("/auth/google/", { id_token: idToken }).then(r => r.data);
export const logout = (refresh: string) => adminApi.post("/auth/logout/", { refresh });
export const me = () => adminApi.get<User>("/auth/me/").then(r => r.data);

// Fikr-mulohaza: `me().feedback_due` yoki publish javobidagi `ask_feedback` bo'lsa so'raladi
export const submitFeedback = (data: FeedbackIn) => adminApi.post<Feedback>("/feedback/", data).then(r => r.data);
// Voz kechish — backend boshqa so'ramaydi
export const dismissFeedback = () => adminApi.post("/feedback/dismiss/");

// Testlar
export const listExams = (params: { status?: string; page?: number }) =>
  adminApi.get<Paginated<Exam>>("/admin/exams/", { params }).then(r => r.data);
// Yangi test: vaqt butun test uchun (default 1 soat)
export const createExam = (title: string) =>
  adminApi.post<Exam>("/admin/exams/", { title, timing_mode: "total", total_time_sec: 3600 }).then(r => r.data);
export const getExam = (id: number | string) => adminApi.get<ExamDetail>(`/admin/exams/${id}/`).then(r => r.data);
export const patchExam = (id: number | string, data: Record<string, unknown>) =>
  adminApi.patch<ExamDetail>(`/admin/exams/${id}/`, data).then(r => r.data);
// open test uchun force kerak: backend avval yopadi (ichkaridagilar majburan topshiriladi), keyin o'chiradi
export const deleteExam = (id: number | string, force = false) =>
  adminApi.delete(`/admin/exams/${id}/`, { params: force ? { force: true } : undefined });
export const publishExam = (id: number | string) => adminApi.post<PublishResponse>(`/admin/exams/${id}/publish/`).then(r => r.data);
export const closeExam = (id: number | string) => adminApi.post(`/admin/exams/${id}/close/`).then(r => r.data);
export const archiveExam = (id: number | string) => adminApi.post(`/admin/exams/${id}/archive/`).then(r => r.data);
export const duplicateExam = (id: number | string) => adminApi.post<Exam>(`/admin/exams/${id}/duplicate/`).then(r => r.data);

// Savollar
export const createQuestion = (examId: number | string, data: QuestionInput) =>
  adminApi.post<Question>(`/admin/exams/${examId}/questions/`, data).then(r => r.data);
export const patchQuestion = (qid: number, data: Partial<QuestionInput>) =>
  adminApi.patch<Question>(`/admin/questions/${qid}/`, data).then(r => r.data);
export const deleteQuestion = (qid: number) => adminApi.delete(`/admin/questions/${qid}/`);
export const reorderQuestions = (examId: number | string, order: number[]) =>
  adminApi.post(`/admin/exams/${examId}/questions/reorder/`, { order });
export const uploadQuestionImage = (qid: number, file: File) => {
  const fd = new FormData();
  fd.append("image", file);
  return adminApi.put<Question>(`/admin/questions/${qid}/image/`, fd).then(r => r.data);
};
export const deleteQuestionImage = (qid: number) => adminApi.delete(`/admin/questions/${qid}/image/`);

// Ishtirokchilar
export const listParticipants = (examId: number | string) =>
  adminApi.get<ParticipantRow[]>(`/admin/exams/${examId}/participants/`).then(r => r.data);
export const getParticipant = (pid: string) =>
  adminApi.get<ParticipantDetail>(`/admin/participants/${pid}/`).then(r => r.data);
export const participantAction = (pid: string, action: "accept" | "reject" | "resume" | "kick", note?: string) =>
  adminApi.post<ParticipantDetail>(`/admin/participants/${pid}/${action}/`, note !== undefined ? { note } : {}).then(r => r.data);

// Natijalar
export const getResults = (examId: number | string) =>
  adminApi.get<ParticipantRow[]>(`/admin/exams/${examId}/results/`).then(r => r.data);

/** Blob javobni fayl sifatida yuklab beradi */
async function downloadBlob(url: string, filename: string, params?: Record<string, unknown>) {
  const r = await adminApi.get(url, { responseType: "blob", params });
  const href = URL.createObjectURL(r.data);
  Object.assign(document.createElement("a"), { href, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export type ExportFormat = "xlsx" | "pdf";
export const downloadResults = (examId: number | string, code: string | null, format: ExportFormat = "xlsx") =>
  downloadBlob(`/admin/exams/${examId}/results/export/`, `results_${code ?? examId}.${format}`, { format });

// Tahlil (obunasiz: faqat summary + locked)
export const getAnalytics = (examId: number | string) =>
  adminApi.get<ExamAnalytics>(`/admin/exams/${examId}/analytics/`).then(r => r.data);
export const getStudentProgress = (id: number | string) =>
  adminApi.get<StudentProgress>(`/admin/students/${id}/progress/`).then(r => r.data);
export const downloadStudentProgress = (id: number | string, name: string) =>
  downloadBlob(`/admin/students/${id}/progress/export/`, `${name || "student"}_dinamika.pdf`, { format: "pdf" });
export const getGroupProgress = (id: number | string) =>
  adminApi.get<GroupProgress>(`/admin/groups/${id}/progress/`).then(r => r.data);
export const compareGroups = (ids: number[], from?: string, to?: string) =>
  adminApi.get<GroupsCompare>("/admin/groups/compare/", { params: { ids: ids.join(","), from: from || undefined, to: to || undefined } }).then(r => r.data);

// Ota-onalarga Telegram orqali natija (o'qituvchi tugmani bosganda)
export const notifyParents = (examId: number | string, resend = false) =>
  adminApi.post<NotifyQueued>(`/admin/exams/${examId}/notify-parents/`, { resend }).then(r => r.data);
export const getNotifyStatus = (examId: number | string) =>
  adminApi.get<NotifyStatus>(`/admin/exams/${examId}/notify-parents/`, { skipPaywall: true }).then(r => r.data);
export const getBot = () => adminApi.get<BotInfo>("/telegram/bot/").then(r => r.data);

// Guruhlar va o'quvchilar
export const listGroups = () => adminApi.get<Group[]>("/admin/groups/").then(r => r.data);
export const createGroup = (name: string) => adminApi.post<Group>("/admin/groups/", { name }).then(r => r.data);
export const renameGroup = (id: number, name: string) => adminApi.patch<Group>(`/admin/groups/${id}/`, { name }).then(r => r.data);
export const deleteGroup = (id: number) => adminApi.delete(`/admin/groups/${id}/`);
export const listStudents = (groupId: number) => adminApi.get<Student[]>(`/admin/groups/${groupId}/students/`).then(r => r.data);
export const createStudent = (groupId: number, data: { full_name: string; parent_phones: string[] }) =>
  adminApi.post<Student>(`/admin/groups/${groupId}/students/`, data).then(r => r.data);
export const patchStudent = (id: number, data: StudentInput) => adminApi.patch<Student>(`/admin/students/${id}/`, data).then(r => r.data);
/** Arxivlash (is_active=false) */
export const archiveStudent = (id: number) => adminApi.delete(`/admin/students/${id}/`);
export const regenerateCode = (id: number) => adminApi.post<Student>(`/admin/students/${id}/regenerate-code/`).then(r => r.data);
export const unlinkParent = (contactId: number) => adminApi.delete(`/admin/parent-contacts/${contactId}/`);
export function importStudents(groupId: number, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return adminApi.post<ImportResult>(`/admin/groups/${groupId}/import/`, fd).then(r => r.data);
}
export const downloadImportTemplate = () => downloadBlob("/admin/groups/import-template/", "oquvchilar_shablon.xlsx");

// Tarif (P2P): kartaga o'tkazma + chek, superadmin Django admin'da tasdiqlaydi
export const getBilling = () => adminApi.get<BillingInfo>("/billing/me/").then(r => r.data);
export const getPlans = () => adminApi.get<PlansResponse>("/billing/plans/").then(r => r.data);
/** Mening to'lovlarim (yangisi birinchi) */
export const listPayments = () =>
  adminApi.get<Payment[] | Paginated<Payment>>("/billing/payments/").then(r => (Array.isArray(r.data) ? r.data : r.data.results ?? []));
/** Chek yuborish. Content-Type'ni axios o'zi (boundary bilan) qo'yadi */
export function submitPayment(plan: Plan, receipt: File, centerName?: string, onProgress?: (p: number) => void) {
  const fd = new FormData();
  fd.append("plan", plan);
  fd.append("receipt", receipt);
  if (plan === "center") fd.append("center_name", (centerName ?? "").trim());
  return adminApi.post<Payment>("/billing/payments/", fd, {
    onUploadProgress: e => { if (e.total) onProgress?.(e.loaded / e.total); },
  }).then(r => r.data);
}
export const listMembers = () => adminApi.get<CenterMember[]>("/billing/members/").then(r => r.data);
export const addMember = (email: string) => adminApi.post<CenterMember>("/billing/members/", { email }).then(r => r.data);
export const removeMember = (id: number) => adminApi.delete(`/billing/members/${id}/`).then(() => undefined);
