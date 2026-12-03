import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AuthCard } from './LoginPage'
import { getSupabaseClient } from '../../lib/supabase'

function signupErrorMessage(error: unknown) {
  if (error instanceof Error && /signups not allowed/i.test(error.message)) {
    return 'New accounts are disabled in Supabase. Enable “Allow new users to sign up” under Authentication settings. To skip confirmation emails, turn off “Confirm email” instead; keep Email sign-in enabled.'
  }
  return error instanceof Error ? error.message : 'Unable to create your account. Please try again.'
}

export function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Those passwords do not match yet.')
      return
    }

    setBusy(true)
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const { data, error: signupError } = await getSupabaseClient().auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { timezone },
          emailRedirectTo: `${window.location.origin}/setup`,
        },
      })
      if (signupError) throw signupError
      if (!data.session) {
        setSent(true)
      } else {
        window.location.assign('/setup')
      }
    } catch (signupError) {
      setError(signupErrorMessage(signupError))
    } finally {
      setBusy(false)
    }
  }

  async function resendConfirmation() {
    setError(null)
    setResendMessage(null)
    setResending(true)
    try {
      const { error: resendError } = await getSupabaseClient().auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/setup` },
      })
      if (resendError) throw resendError
      setResendMessage('If this address still needs confirmation, a new link has been sent.')
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Unable to resend the confirmation email.')
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthCard eyebrow="Start your shared space" title={sent ? 'Check your inbox.' : 'A little closer starts here.'}>
      {sent ? (
        <div className="space-y-4 text-center">
          <p className="text-sm leading-6 text-muted">If this address can be confirmed, a link will arrive at <strong className="text-ink dark:text-warm-100">{email}</strong>. Check your spam folder too.</p>
          <p className="text-xs leading-5 text-muted">Email delivery is handled by Supabase. If nothing arrives, make sure Email is enabled and SMTP is configured in your Supabase project.</p>
          {error && <p className="rounded-xl bg-red-50 p-3 text-left text-sm text-red-800" role="alert">{error}</p>}
          {resendMessage && <p className="rounded-xl bg-sage/10 p-3 text-left text-sm text-ink dark:text-warm-100" role="status">{resendMessage}</p>}
          <Button busy={resending} className="w-full" onClick={() => void resendConfirmation()} type="button" variant="secondary">
            Resend confirmation email
          </Button>
          <p className="text-sm text-muted">Already confirmed? <Link className="font-semibold text-accent" to="/login">Log in</Link></p>
        </div>
      ) : (
        <>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input autoComplete="email" label="Email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
            <Input autoComplete="new-password" hint="At least 8 characters" label="Password" minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
            <Input autoComplete="new-password" label="Confirm password" onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
            {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
            <Button busy={busy} className="w-full" type="submit">Create account</Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted">Already have an account? <Link className="font-semibold text-accent" to="/login">Log in</Link></p>
        </>
      )}
    </AuthCard>
  )
}
