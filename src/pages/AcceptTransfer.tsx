import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ownerTransferApi, type OwnerTransferPreview } from '@/api/owner-transfer.api'
import { InviteSetupLayout } from '@/components/auth/InviteSetupLayout'
import { Field, FieldError, GoogleButton, Input, OrDivider, PrimaryButton } from '@/components/ui'
import { ROUTES } from '@/config/routes'
import { ownerTransferContent } from '@/content/owner-transfer'
import { useAuth } from '@/lib/auth'
import { ApiError, errorMessage } from '@/lib/errors'
import { clearPendingTransfer, takeTransferToken } from '@/lib/pending-transfer'
import { queryKeys } from '@/lib/query-keys'
import { supabase } from '@/lib/supabase'
import { fillCopy } from '@/lib/utils'

const copy = ownerTransferContent.accept
const linkClass = 'text-sm font-semibold text-primary underline underline-offset-2 disabled:opacity-60'

const isInvalidLink = (error: unknown) => error instanceof ApiError && error.code === 'TRANSFER_LINK_INVALID'

/**
 * `/accept-transfer#token=…`: where the account transfer email lands. The person signs in or creates a login (Google or
 * password) with the address it was sent to, then accepts. Nothing here calls POST /auth/signup, and `ensureProfile`
 * skips this path, so no new business is created.
 */
export default function AcceptTransfer() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { session } = useAuth()
  const [token] = useState(takeTransferToken)
  const [preview, setPreview] = useState<OwnerTransferPreview | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<'create' | 'sign-in'>('create')
  const [checkEmail, setCheckEmail] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  /** null until they type: the login's own name (Google gives one) is suggested. */
  const [typedName, setTypedName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const markInvalid = useCallback(() => {
    clearPendingTransfer()
    setInvalid(true)
  }, [])

  const load = useCallback(async () => {
    if (!token) return
    try {
      setPreview(await ownerTransferApi.preview(token))
      setLoadError(null)
    } catch (err) {
      if (isInvalidLink(err)) markInvalid()
      else setLoadError(errorMessage(err))
    }
  }, [markInvalid, token])

  useEffect(() => {
    void load()
  }, [load])

  /** Runs one action with the buttons locked and its failure shown on the page. */
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      if (isInvalidLink(err)) markInvalid()
      else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!token) return <Message title={copy.missing.title} body={copy.missing.body} />
  if (invalid) {
    return (
      <Message title={copy.invalid.title} body={copy.invalid.body}>
        <Link to={ROUTES.login} className={linkClass}>{copy.invalid.action}</Link>
      </Message>
    )
  }
  if (loadError) {
    return (
      <Message title={copy.failed.title} body={loadError}>
        <button type="button" onClick={() => void load()} className={linkClass}>{copy.failed.action}</button>
      </Message>
    )
  }
  if (!preview) {
    return (
      <InviteSetupLayout>
        <p role="status" className="text-center text-sm text-muted">{copy.loading}</p>
      </InviteSetupLayout>
    )
  }

  const { email } = preview

  async function accept(transferToken: string, name: string, accessToken: string) {
    await ownerTransferApi.accept(transferToken, name, accessToken)
    clearPendingTransfer()
    // Both answered "no profile" until now; the route guards need the new answers.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.me }),
      queryClient.invalidateQueries({ queryKey: queryKeys.setup.status }),
    ])
    navigate(ROUTES.dashboard, { replace: true })
  }

  if (session) {
    const current = String(session.user.email)
    if (current.toLowerCase() !== email.toLowerCase()) {
      return (
        <Message title={copy.wrongAccount.title} body={fillCopy(copy.wrongAccount.body, { current, email })}>
          <PrimaryButton type="button" loading={busy} onClick={() => void run(() => supabase.auth.signOut({ scope: 'local' }))}>
            {copy.wrongAccount.action}
          </PrimaryButton>
          <button
            type="button"
            className={linkClass}
            onClick={() => {
              clearPendingTransfer()
              // A full load, so a login without an account is set up normally instead of staying half signed in.
              window.location.assign(ROUTES.home)
            }}
          >
            {copy.wrongAccount.cancel}
          </button>
        </Message>
      )
    }
    const suggested: unknown = session.user.user_metadata?.full_name ?? session.user.user_metadata?.name
    const name = typedName ?? (typeof suggested === 'string' ? suggested : '')
    return (
      <Message title={copy.title} body={fillCopy(copy.confirmBody, { email })}>
        <Facts />
        <form
          noValidate
          className="space-y-4 text-left"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim()) return setError(copy.errors.nameRequired)
            void run(() => accept(token, name.trim(), session.access_token))
          }}
        >
          <Field label={copy.name}>
            <Input
              value={name}
              onChange={(event) => setTypedName(event.target.value)}
              placeholder={copy.namePlaceholder}
              maxLength={255}
              autoComplete="name"
            />
          </Field>
          <PrimaryButton loading={busy}>{busy ? copy.accepting : copy.accept}</PrimaryButton>
          {error ? <FieldError message={error} /> : null}
        </form>
      </Message>
    )
  }

  if (checkEmail) {
    return (
      <Message title={copy.checkEmail.title} body={fillCopy(copy.checkEmail.body, { email })}>
        <button
          type="button"
          className={linkClass}
          onClick={() => {
            setCheckEmail(false)
            setMode('sign-in')
          }}
        >
          {copy.checkEmail.action}
        </button>
      </Message>
    )
  }

  // The token stays in this browser (pending-transfer.ts); ensureProfile brings the person back here.
  const redirectTo = `${window.location.origin}${ROUTES.authCallback}`

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'sign-in') {
      void run(async () => {
        const { error: failed } = await supabase.auth.signInWithPassword({ email, password })
        if (failed) setError(/invalid login credentials/i.test(failed.message) ? copy.errors.signIn : failed.message)
      })
      return
    }
    if (password.length < 8) return setError(copy.errors.passwordShort)
    if (password !== confirm) return setError(copy.errors.mismatch)
    void run(async () => {
      const { data, error: failed } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
      // Same screen whether or not the address already has a login.
      if (failed && !/already (been )?registered/i.test(failed.message)) setError(failed.message)
      else if (!data.session) setCheckEmail(true)
    })
  }

  function google() {
    void run(async () => {
      const { error: failed } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, queryParams: { login_hint: email, prompt: 'select_account' } },
      })
      if (failed) setError(failed.message)
    })
  }

  return (
    <Message title={copy.title} body={fillCopy(copy.signInBody, { email })}>
      <Facts />
      <GoogleButton onClick={google} disabled={busy} />
      <OrDivider />
      <form onSubmit={submit} noValidate className="space-y-4 text-left">
        <Field label={copy.email}>
          <Input type="email" value={email} readOnly autoComplete="username" className="bg-surface text-muted" />
        </Field>
        <Field label={copy.password}>
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
          />
        </Field>
        {mode === 'create' ? (
          <Field label={copy.confirmPassword}>
            <Input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" />
          </Field>
        ) : (
          <Link to={ROUTES.forgotPassword} className={linkClass}>{copy.forgot}</Link>
        )}
        <PrimaryButton loading={busy}>{busy ? copy.working : mode === 'create' ? copy.createLogin : copy.signIn}</PrimaryButton>
        {error ? <FieldError message={error} /> : null}
      </form>
      <button
        type="button"
        className={linkClass}
        onClick={() => {
          setMode(mode === 'create' ? 'sign-in' : 'create')
          setError(null)
        }}
      >
        {mode === 'create' ? copy.haveLogin : copy.needLogin}
      </button>
    </Message>
  )
}

function Facts() {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-left text-sm text-foreground">
      {copy.facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  )
}

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <InviteSetupLayout>
      <div className="space-y-5 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-balance text-foreground">{title}</h1>
        <p className="text-sm leading-relaxed text-muted">{body}</p>
        {children}
      </div>
    </InviteSetupLayout>
  )
}
