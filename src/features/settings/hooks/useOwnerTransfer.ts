import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ownerTransferApi } from '@/api/owner-transfer.api'
import { queryKeys } from '@/lib/query-keys'

export const OWNER_TRANSFER_KEY = [...queryKeys.settings.all, 'owner-transfer'] as const

/** GET /owner-transfer (ADMIN only). */
export function useOwnerTransfer() {
  return useQuery({ queryKey: OWNER_TRANSFER_KEY, queryFn: ({ signal }) => ownerTransferApi.get(signal) })
}

export function useStartOwnerTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (newEmail: string) => ownerTransferApi.start(newEmail),
    meta: { silenceGlobalError: true }, // shown in the panel
    onSuccess: (result) => queryClient.setQueryData(OWNER_TRANSFER_KEY, result),
    // When the emails fail, the transfer this one replaced is gone too.
    onError: () => void queryClient.invalidateQueries({ queryKey: OWNER_TRANSFER_KEY }),
  })
}

export function useCancelOwnerTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => ownerTransferApi.cancel(),
    meta: { silenceGlobalError: true },
    onSuccess: () => queryClient.setQueryData(OWNER_TRANSFER_KEY, { pending: null }),
  })
}
