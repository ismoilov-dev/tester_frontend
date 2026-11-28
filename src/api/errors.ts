export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: any = {}) { super(message); }
}

/** Server `message` bermasa ishlatiladigan matnlar (v2.1 xato kodlari) */
export const ERROR_TEXT: Record<string, string> = {
  SUBSCRIPTION_REQUIRED: "Obuna tugagan. Davom etish uchun to'lov qiling.",
  PAYMENT_PENDING: "Avvalgi chek hali tekshirilmoqda.",
  MEMBER_EXISTS: "Bu o'qituvchi allaqachon markazda.",
  MEMBER_LIMIT: "Markaz limiti to'lgan.",
  GROUP_IN_USE: "Guruh testga biriktirilgan, o'chirib bo'lmaydi.",
  TOO_MANY_PARENTS: "O'quvchiga ko'pi bilan 3 ota-ona.",
  INVALID_PHONE: "Telefon raqami noto'g'ri.",
  INVALID_IMPORT_FILE: "Fayl noto'g'ri. Shablondan foydalaning.",
  STUDENT_NOT_IN_EXAM: "Bu o'quvchi bu testda yo'q.",
  STUDENT_ALREADY_JOINED: "Siz allaqachon kirgansiz, o'qituvchiga murojaat qiling.",
  PARENT_NOTIFY_OFF: "Bu testda ota-onaga yuborish yoqilmagan.",
  TELEGRAM_DISABLED: "Telegram bot hozir o'chiq.",
};

export function toApiError(e: any): ApiError {
  if (e instanceof ApiError) return e;
  const r = e?.response;
  if (!r) return new ApiError(0, "NETWORK", "Internet aloqasi yo'q");
  const err = r.data?.error ?? {};
  const code = String(err.code ?? "UNKNOWN");
  return new ApiError(r.status, code, err.message ?? ERROR_TEXT[code.toUpperCase()] ?? r.data?.detail ?? "Xatolik", err.details ?? {});
}

export const errMsg = (e: unknown) => toApiError(e).message;

/** Backend xato kodlari aralash registrda (not_authenticated / PAYMENT_PENDING) — registrsiz solishtiramiz */
export const isCode = (e: unknown, code: string) => toApiError(e).code.toUpperCase() === code.toUpperCase();
