import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { AuthCard } from './LoginPage'
import { getSupabaseClient } from '../../lib/supabase'

export function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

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
      setError(signupError instanceof Error ? signupError.message : 'Unable to create your account. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard eyebrow="Start your shared space" title={sent ? 'Check your inbox.' : 'A little closer starts here.'}>
      {sent ? (
        <p className="text-center text-sm leading-6 text-muted">We sent a confirmation link to <strong className="text-ink dark:text-warm-100">{email}</strong>. Open it to finish creating your account.</p>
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
