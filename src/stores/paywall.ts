import { create } from "zustand";

/** Obuna kerak modali (PaywallModal): istalgan so'rov 402 SUBSCRIPTION_REQUIRED qaytarsa ochiladi.
 *  AdminLayout'da bir marta render qilinadi. */
interface PaywallState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export const usePaywall = create<PaywallState>(set => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));
