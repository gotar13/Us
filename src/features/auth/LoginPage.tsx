import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { getSupabaseClient } from '../../lib/supabase'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const { error: authError } = await getSupabaseClient().auth.signInWithPassword({ email: email.trim(), password })
      if (authError) throw authError
      navigate(destination || '/', { replace: true })
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to log in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard eyebrow="Welcome back" title="Your space is right here.">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Input autoComplete="email" label="Email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        <Input autoComplete="current-password" label="Password" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        <div className="text-right">
          <Link className="text-sm font-medium text-accent hover:underline" to="/forgot-password">Forgot password?</Link>
        </div>
        <Button busy={busy} className="w-full" type="submit">Log in</Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">New to Us? <Link className="font-semibold text-accent" to="/signup">Create an account</Link></p>
    </AuthCard>
  )
}

export function AuthCard({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-10">
      <div className="w-full max-w-md">
        <Link aria-label="Back to home" className="mx-auto mb-5 flex w-fit items-center gap-2 text-accent" to="/">
          <Heart className="h-6 w-6 fill-current" />
          <span className="font-display text-xl font-bold text-ink dark:text-warm-100">us</span>
        </Link>
        <Card className="p-6 sm:p-8">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.15em] text-accent">{eyebrow}</p>
          <h1 className="mb-6 mt-2 text-center font-display text-2xl font-semibold text-ink dark:text-warm-100">{title}</h1>
          {children}
        </Card>
      </div>
    </main>
  )
}
