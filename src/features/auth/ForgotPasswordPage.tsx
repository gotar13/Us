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
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to send a reset link. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard eyebrow="Password reset" title="Let’s get you back in.">
      {sent ? (
        <p className="text-center text-sm leading-6 text-muted">If an account exists for <strong className="text-ink dark:text-warm-100">{email}</strong>, a reset link is on its way.</p>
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
