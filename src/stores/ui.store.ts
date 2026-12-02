import { create } from 'zustand'

export type UiModal =
  | { type: 'confirm-delete'; id?: string }
  | { type: 'confirm-bulk-replace'; id?: string }
  | { type: 'unsaved-changes'; id?: string }

export interface UiToast {
  id: string
  message: string
  description?: string
  tone?: 'default' | 'error'
  durationMs?: number
  /** A button in the toast, e.g. Retry after a network failure (GAP-005). Clicking dismisses it. */
  action?: { label: string; onClick: () => void }
  /** Toasts sharing a key are shown once — a second push while one is open is ignored. */
  key?: string
}

type NewUiToast = Omit<UiToast, 'id'>

interface UiState {
  modal: UiModal | null
  toasts: UiToast[]
  /** The first-run app tour (`OnboardingGuide`) is showing. */
  tourOpen: boolean
  setTourOpen: (open: boolean) => void
  openModal: (modal: UiModal) => void
  closeModal: () => void
  pushToast: (toast: NewUiToast) => string
  dismissToast: (id: string) => void
}

function createToastId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export const useUiStore = create<UiState>((set, get) => ({
  modal: null,
  toasts: [],
  tourOpen: false,
  setTourOpen: (tourOpen) => set({ tourOpen }),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
  pushToast: (toast) => {
    const existing = toast.key ? get().toasts.find((item) => item.key === toast.key) : undefined
    if (existing) return existing.id
    const id = createToastId()
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }))
    return id
  },
  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}))
