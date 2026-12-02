import { api } from '@/api/client'

/** CONTRACT-DIFF: `/owner-transfer` is not in the generated OpenAPI types yet. */

export type PendingOwnerTransfer = {
  newEmail: string
  expiresAt: string
  createdAt: string
  expired: boolean
}

export type OwnerTransferResult = { pending: PendingOwnerTransfer | null }

export type OwnerTransferPreview = { email: string; expiresAt: string }

export const ownerTransferApi = {
  get: (signal?: AbortSignal) => api<OwnerTransferResult>('/owner-transfer', { signal }),
  start: (newEmail: string) =>
    api<OwnerTransferResult>('/owner-transfer', { method: 'POST', body: JSON.stringify({ newEmail }) }),
  cancel: () => api<void>('/owner-transfer', { method: 'DELETE' }),
  /** Public: the new owner may not have a login yet. The token goes in the body, never in a URL. */
  preview: (token: string) =>
    api<OwnerTransferPreview>('/owner-transfer/preview', { method: 'POST', body: JSON.stringify({ token }), public: true }),
  /** `name` replaces the previous owner's name on the account. */
  accept: (token: string, name: string, accessToken: string) =>
    api<void>('/owner-transfer/accept', { method: 'POST', body: JSON.stringify({ token, name }), accessToken }),
}
