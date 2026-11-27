import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useAuth } from '../../hooks/useAuth'
import { getSupabaseClient } from '../../lib/supabase'
import { AuthCard } from './LoginPage'

export function ResetPasswordPage() {
  const { user, loading } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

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
      const { error: updateError } = await getSupabaseClient().auth.updateUser({ password })
      if (updateError) throw updateError
      navigate('/', { replace: true })
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update your password.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <main className="grid min-h-dvh place-items-center bg-app text-sm text-muted">Checking your reset link…</main>
  }

  return (
    <AuthCard eyebrow="Password reset" title={user ? 'Choose a new password.' : 'This link needs a refresh.'}>
      {user ? (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input autoComplete="new-password" hint="At least 8 characters" label="New password" minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          <Input autoComplete="new-password" label="Confirm new password" onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
          <Button busy={busy} className="w-full" type="submit">Update password</Button>
        </form>
      ) : (
        <div className="text-center text-sm leading-6 text-muted">
          <p>We couldn’t verify your reset link. Request a fresh one and try again.</p>
          <Link className="mt-4 inline-block font-semibold text-accent" to="/forgot-password">Request another reset link</Link>
        </div>
      )}
    </AuthCard>
  )
}
