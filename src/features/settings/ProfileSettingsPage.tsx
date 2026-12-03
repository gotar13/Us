import { useEffect, useState, type FormEvent } from 'react'
import { CalendarCheck2, LogOut, Moon, Sun, Unlink, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { useTheme } from '../../hooks/useTheme'
import type { ThemeMode } from '../../providers/ThemeProvider'
import { getSupabaseClient } from '../../lib/supabase'
import { CalendarSyncModal } from '../memories/CalendarSyncModal'
import { useMilestones, useTimeCapsules } from '../memories/useMemories'
import { PushNotificationCard } from './PushNotificationCard'

export function ProfileSettingsPage() {
  const { user, profile, refreshProfile } = useAuth()
  const coupleQuery = useCouple()
  const couple = coupleQuery.data?.couple
  const milestonesQuery = useMilestones(couple?.id)
  const capsulesQuery = useTimeCapsules(couple?.id)
  const { mode, accent, preset, setMode, setAccent, setPreset } = useTheme()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [city, setCity] = useState('')
  const [timezone, setTimezone] = useState('')
  const [quietStart, setQuietStart] = useState('')
  const [quietEnd, setQuietEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const [unpairOpen, setUnpairOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)

  useEffect(() => {
    if (!profile) return
    setDisplayName(profile.display_name)
    setUsername(profile.username ?? '')
    setCity(profile.city ?? '')
    setTimezone(profile.timezone)
    setQuietStart(profile.quiet_hours_start?.slice(0, 5) ?? '')
    setQuietEnd(profile.quiet_hours_end?.slice(0, 5) ?? '')
  }, [profile])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    const normalizedUsername = username.trim().toLowerCase().replace(/^@/, '')
    if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
      showToast('Username must be 3–20 lowercase letters, numbers, or underscores.', 'error')
      return
    }
    if (!timezone.trim()) {
      showToast('Please enter a timezone.', 'error')
      return
    }
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: timezone.trim() })
    } catch {
      showToast('Enter a valid IANA timezone, such as Europe/Budapest.', 'error')
      return
    }
    setBusy(true)
    try {
      const { error } = await getSupabaseClient().from('profiles').update({
        display_name: displayName.trim(),
        username: normalizedUsername,
        city: city.trim() || null,
        timezone: timezone.trim(),
        quiet_hours_start: quietStart || null,
        quiet_hours_end: quietEnd || null,
      }).eq('id', user.id)
      if (error) throw error
      await refreshProfile()
      showToast('Your profile is saved.')
    } catch (saveError) {
      showToast(saveError instanceof Error ? saveError.message : 'Unable to save your profile.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function unpair() {
    setBusy(true)
    try {
      const { error } = await getSupabaseClient().rpc('unpair_couple')
      if (error) throw error
      await refreshProfile()
      showToast('Your shared space has been dissolved.')
      navigate('/pair', { replace: true })
    } catch (unpairError) {
      showToast(unpairError instanceof Error ? unpairError.message : 'Unable to unpair right now.', 'error')
    } finally {
      setBusy(false)
      setUnpairOpen(false)
    }
  }

  async function logout() {
    try {
      const { error } = await getSupabaseClient().auth.signOut()
      if (error) throw error
      navigate('/', { replace: true })
    } catch (logoutError) {
      showToast(logoutError instanceof Error ? logoutError.message : 'Unable to log out.', 'error')
    }
  }

  return (
    <>
      <Card>
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent"><UserRound className="h-5 w-5" /></span>
          <div>
            <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Your profile</h2>
            <p className="text-sm text-muted">A few details that make this space yours.</p>
          </div>
        </div>
        <form className="space-y-4" onSubmit={saveProfile}>
          <Input autoComplete="name" label="Display name" maxLength={60} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} />
          <Input autoCapitalize="none" autoComplete="username" label="@username" maxLength={20} onChange={(event) => setUsername(event.target.value.toLowerCase())} pattern="[a-zA-Z0-9_]{3,20}" required value={username} />
          <Input autoComplete="address-level2" label="City" maxLength={100} onChange={(event) => setCity(event.target.value)} value={city} />
          <Input label="Timezone (IANA name)" onChange={(event) => setTimezone(event.target.value)} required value={timezone} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Quiet hours start" onChange={(event) => setQuietStart(event.target.value)} type="time" value={quietStart} />
            <Input label="Quiet hours end" onChange={(event) => setQuietEnd(event.target.value)} type="time" value={quietEnd} />
          </div>
          <Button busy={busy} className="w-full" type="submit">Save profile</Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Make it feel like you</h2>
        <p className="mt-1 text-sm text-muted">Your theme is saved on this device.</p>
        <label className="mt-4 block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
          Seasonal preset
          <select className="w-full rounded-2xl border border-stone-200 bg-card px-4 py-3 dark:border-white/10" onChange={(event) => {
            const value = event.target.value
            if (value === 'cozy' || value === 'winter' || value === 'spring') setPreset(value)
          }} value={preset}>
            <option value="cozy">Cozy default</option>
            <option value="winter">Winter</option>
            <option value="spring">Spring</option>
          </select>
        </label>
        <div aria-label="Color mode" className="mt-4 grid grid-cols-2 gap-2">
          {(['light', 'dark'] as const).map((theme: ThemeMode) => (
            <button aria-pressed={mode === theme} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold ring-1 transition ${mode === theme ? 'bg-accent text-white ring-accent' : 'bg-card text-muted ring-black/10 dark:ring-white/10'}`} key={theme} onClick={() => setMode(theme)} type="button">
              {theme === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
        <p className="mb-2 mt-5 text-sm font-medium text-ink dark:text-warm-100">Accent palette</p>
        <div className="flex flex-wrap gap-2">
          {([
            ['terracotta', 'Terracotta', 'bg-terracotta'],
            ['rose', 'Dusty rose', 'bg-rose'],
            ['sage', 'Sage green', 'bg-sage'],
          ] as const).map(([key, label, swatch]) => (
            <button aria-pressed={accent === key} className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ring-1 ${accent === key ? 'ring-accent' : 'ring-black/10 dark:ring-white/10'}`} key={key} onClick={() => setAccent(key)} type="button">
              <span className={`h-3 w-3 rounded-full ${swatch}`} /> {label}
            </button>
          ))}
        </div>
      </Card>

      <PushNotificationCard />

      {couple && (
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sage/15 text-sage">
              <CalendarCheck2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Calendar sync</h2>
              <p className="text-sm text-muted">Connect Apple Calendar & Google Calendar to your shared dates.</p>
            </div>
          </div>
          <Button className="w-full" onClick={() => setCalendarOpen(true)} type="button" variant="secondary">
            <CalendarCheck2 className="h-4 w-4 text-sage" /> Connect Apple & Google Calendar
          </Button>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Account</h2>
        <Button className="w-full" onClick={() => setUnpairOpen(true)} type="button" variant="secondary"><Unlink className="h-4 w-4" /> Unpair</Button>
        <Button className="w-full" onClick={() => void logout()} type="button" variant="ghost"><LogOut className="h-4 w-4" /> Log out</Button>
      </Card>

      {couple && (
        <CalendarSyncModal
          capsules={capsulesQuery.data ?? []}
          couple={couple}
          milestones={milestonesQuery.data ?? []}
          onClose={() => setCalendarOpen(false)}
          open={calendarOpen}
        />
      )}

      <Modal onClose={() => setUnpairOpen(false)} open={unpairOpen} title="Dissolve your shared space?">
        <p className="text-sm leading-6 text-muted">Both of you will be unpaired and the shared space will be removed. This can’t be undone.</p>
        <div className="mt-6 flex gap-3">
          <Button className="flex-1" onClick={() => setUnpairOpen(false)} type="button" variant="secondary">Keep our space</Button>
          <Button busy={busy} className="flex-1" onClick={() => void unpair()} type="button" variant="danger">Dissolve</Button>
        </div>
      </Modal>
    </>
  )
}
