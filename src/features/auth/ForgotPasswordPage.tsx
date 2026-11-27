import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AuthCard } from './LoginPage'
import { getSupabaseClient } from '../../lib/supabase'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const { error: resetError } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (resetError) throw resetError
      setSent(true)
      setResendNotice(null)
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to send a reset link. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function resendResetLink() {
    setError(null)
    setBusy(true)
    try {
      const { error: resetError } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (resetError) throw resetError
      setResendNotice('If an account exists for that email, another reset link is on its way.')
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to resend the reset link.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard eyebrow="Password reset" title="Let’s get you back in.">
      {sent ? (
        <div className="space-y-4 text-center">
          <p className="text-sm leading-6 text-muted">If an account exists for <strong className="text-ink dark:text-warm-100">{email}</strong>, a reset link is on its way. Check your spam folder too.</p>
          {error && <p className="rounded-xl bg-red-50 p-3 text-left text-sm text-red-800" role="alert">{error}</p>}
          {resendNotice && <p className="rounded-xl bg-sage/10 p-3 text-left text-sm text-ink dark:text-warm-100" role="status">{resendNotice}</p>}
          <Button busy={busy} className="w-full" onClick={() => void resendResetLink()} type="button" variant="secondary">Resend reset link</Button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <p className="text-sm leading-6 text-muted">Enter the email you used to sign up and we’ll send you a reset link.</p>
          <Input autoComplete="email" label="Email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
          <Button busy={busy} className="w-full" type="submit">Send reset link</Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm"><Link className="font-semibold text-accent" to="/login">Back to log in</Link></p>
    </AuthCard>
  )
}
