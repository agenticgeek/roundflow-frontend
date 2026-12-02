import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { DashboardIcon } from '@/components/dashboard/DashboardIcon'
import { dashboardCtaClass } from '@/components/dashboard/dashboard-styles'
import { SettingsFormSkeleton } from '@/components/settings/SettingsSkeletons'
import { Field, FieldError, Input } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useToast } from '@/components/ui/toast'
import { ROUTES } from '@/config/routes'
import { ownerTransferContent } from '@/content/owner-transfer'
import { useCancelOwnerTransfer, useOwnerTransfer, useStartOwnerTransfer } from '@/features/settings/hooks/useOwnerTransfer'
import { ApiError, errorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { cn, fillCopy } from '@/lib/utils'

const copy = ownerTransferContent.settings
const cardClass = 'rounded-lg border border-border bg-card p-6 shadow-sm'
const secondaryButtonClass =
  'rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-60'

/** Settings › Account transfer (ADMIN only): an owner moves their own account to another login. */
export function AccountTransferPanel() {
  const navigate = useNavigate()
  const query = useOwnerTransfer()
  const start = useStartOwnerTransfer()
  const cancel = useCancelOwnerTransfer()
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const newEmail = email.trim()

  if (query.isPending) return <SettingsFormSkeleton />
  if (query.isError) {
    return (
      <div className={cn(cardClass, 'text-sm')}>
        <p className="text-foreground">{copy.loadError}</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 font-semibold text-primary underline underline-offset-2">
          {copy.retry}
        </button>
      </div>
    )
  }
  const { pending } = query.data

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const valid = /^\S+@\S+\.\S+$/.test(newEmail)
    setError(valid ? null : copy.emailInvalid)
    setConfirming(valid)
  }

  async function send() {
    try {
      await start.mutateAsync(newEmail)
      setEmail('')
      showToast(fillCopy(copy.started, { email: newEmail }))
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RECENT_SIGN_IN_REQUIRED') setNeedsSignIn(true)
      else setError(errorMessage(err))
    } finally {
      setConfirming(false)
    }
  }

  async function cancelPending() {
    setError(null)
    try {
      await cancel.mutateAsync()
      showToast(copy.cancelled)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  async function signInAgain() {
    // The route guard sends them back to this address after Login.
    navigate(ROUTES.settingsAccountTransfer, { replace: true })
    await supabase.auth.signOut({ scope: 'local' })
  }

  return (
    <article className={cn(cardClass, 'space-y-5')}>
      <div className="flex items-start gap-3 border-b border-border pb-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-surface text-accent">
          <DashboardIcon name="user" className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">{copy.heading}</h2>
          <p className="mt-0.5 text-sm text-muted">{copy.subheading}</p>
        </div>
      </div>

      <ul className="list-disc space-y-1.5 pl-5 text-sm text-foreground">
        {copy.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>

      {pending ? (
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4 text-sm">
          <p role="status" className="text-foreground">
            {fillCopy(pending.expired ? copy.expired : copy.pending, {
              email: pending.newEmail,
              date: new Date(pending.expiresAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
            })}
          </p>
          <p className="text-muted">{copy.replaceHint}</p>
          <button type="button" onClick={() => void cancelPending()} disabled={cancel.isPending} className={secondaryButtonClass}>
            {copy.cancel}
          </button>
        </div>
      ) : null}

      {needsSignIn ? (
        <div role="alert" className="space-y-3 rounded-xl border border-warning-border bg-warning-surface p-4 text-sm text-warning-foreground">
          <p>{copy.reauth.body}</p>
          <button type="button" onClick={() => void signInAgain()} className={secondaryButtonClass}>
            {copy.reauth.action}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label={copy.emailLabel} labelWeight="medium">
            <Input
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={copy.emailPlaceholder}
            />
          </Field>
          <button type="submit" className={cn(dashboardCtaClass, 'px-4 py-2 text-sm')}>
            {copy.start}
          </button>
        </form>
      )}
      {error ? <FieldError message={error} /> : null}

      <ConfirmDialog
        open={confirming}
        title={copy.confirm.title}
        description={fillCopy(copy.confirm.body, { email: newEmail })}
        confirmLabel={copy.confirm.action}
        pending={start.isPending}
        onConfirm={() => void send()}
        onClose={() => setConfirming(false)}
      />
    </article>
  )
}
