import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useAuth } from '../../hooks/useAuth'
import { getSupabaseClient } from '../../lib/supabase'

const guessedTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function ProfileSetupPage() {
  const { user, profile, loading, refreshProfile } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [city, setCity] = useState('')
  const [timezone, setTimezone] = useState(guessedTimezone)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!profile) return
    setDisplayName(profile.display_name)
    setUsername(profile.username ?? '')
    setCity(profile.city ?? '')
    setTimezone(profile.timezone || guessedTimezone())
  }, [profile])

  if (!loading && profile?.username && profile.display_name.trim()) return <Navigate replace to={profile.couple_id ? '/app/home' : '/pair'} />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setError(null)
    const normalizedUsername = username.trim().toLowerCase().replace(/^@/, '')
    if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
      setError('Your username must be 3–20 characters using lowercase letters, numbers, or underscores.')
      return
    }
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: timezone.trim() })
    } catch {
      setError('Enter a valid IANA timezone, such as Europe/Budapest.')
      return
    }
    setBusy(true)
    try {
      const { error: saveError } = await getSupabaseClient().from('profiles').update({
        display_name: displayName.trim(),
        username: normalizedUsername,
        city: city.trim() || null,
        timezone: timezone.trim(),
      }).eq('id', user.id)
      if (saveError) throw saveError
      await refreshProfile()
      navigate('/pair', { replace: true })
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your profile.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <Card className="w-full max-w-lg p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Make it yours</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-ink dark:text-warm-100">A few little details.</h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-muted">This helps your person find you and makes your shared space feel like yours.</p>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input autoComplete="name" label="Display name" maxLength={60} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} />
          <Input autoCapitalize="none" autoComplete="username" hint="3–20 lowercase letters, numbers, or underscores" label="@username" maxLength={20} onChange={(event) => setUsername(event.target.value.toLowerCase())} pattern="[a-zA-Z0-9_]{3,20}" required value={username} />
          <Input autoComplete="address-level2" label="City (optional)" maxLength={100} onChange={(event) => setCity(event.target.value)} value={city} />
          <Input hint="You can change this anytime in settings." label="Your timezone" onChange={(event) => setTimezone(event.target.value)} required value={timezone} />
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
          <Button busy={busy} className="w-full" type="submit">Continue to your space</Button>
        </form>
      </Card>
    </main>
  )
}
