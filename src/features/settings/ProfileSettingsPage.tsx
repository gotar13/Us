import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  ArrowLeft,
  CalendarCheck2,
  Camera,
  Globe,
  Heart,
  LogOut,
  Moon,
  Sun,
  Trash2,
  Unlink,
  UserRound,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { useCoupleProfiles } from '../../hooks/useCoupleProfiles'
import { useTheme } from '../../hooks/useTheme'
import { getSupabaseClient } from '../../lib/supabase'
import type { ThemeMode } from '../../providers/ThemeProvider'
import { CalendarSyncModal } from '../memories/CalendarSyncModal'
import { useMilestones, useTimeCapsules } from '../memories/useMemories'
import { compressAvatarFile, LOVE_LANGUAGES } from '../relationship/profileOptions'
import { ProfileAvatar } from '../relationship/RelationshipPage'
import { PushNotificationCard } from './PushNotificationCard'

export function ProfileSettingsPage() {
  const { user, refreshProfile } = useAuth()
  const {
    myProfile,
    couple,
    isSavingProfile,
    isSavingCouple,
    updateMyProfile,
    updateCoupleDetails,
  } = useCoupleProfiles()

  const milestonesQuery = useMilestones(couple?.id)
  const capsulesQuery = useTimeCapsules(couple?.id)
  const { mode, accent, preset, setMode, setAccent, setPreset } = useTheme()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const avatarFileInputRef = useRef<HTMLInputElement>(null)

  // Individual profile fields
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [showAvatarUrlInput, setShowAvatarUrlInput] = useState(false)
  const [processingAvatar, setProcessingAvatar] = useState(false)
  const [bio, setBio] = useState('')
  const [loveLanguage, setLoveLanguage] = useState('')
  const [birthday, setBirthday] = useState('')
  const [city, setCity] = useState('')
  const [timezone, setTimezone] = useState('')
  const [quietStart, setQuietStart] = useState('')
  const [quietEnd, setQuietEnd] = useState('')

  // Shared couple fields
  const [coupleName, setCoupleName] = useState('')
  const [anniversaryDate, setAnniversaryDate] = useState('')

  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairOpen, setUnpairOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)

  useEffect(() => {
    if (!myProfile) return
    setDisplayName(myProfile.display_name)
    setUsername(myProfile.username ?? '')
    setAvatarUrl(myProfile.avatar_url ?? '')
    setBio(myProfile.bio ?? '')
    setLoveLanguage(myProfile.love_language ?? '')
    setBirthday(myProfile.birthday ?? '')
    setCity(myProfile.city ?? '')
    setTimezone(myProfile.timezone)
    setQuietStart(myProfile.quiet_hours_start?.slice(0, 5) ?? '')
    setQuietEnd(myProfile.quiet_hours_end?.slice(0, 5) ?? '')
  }, [myProfile])

  useEffect(() => {
    if (!couple) return
    setCoupleName(couple.couple_name ?? '')
    setAnniversaryDate(couple.anniversary_date ?? '')
  }, [couple])

  async function handleAvatarFilePick(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0]
    if (!picked) return
    if (!picked.type.startsWith('image/')) {
      showToast('Please select an image file.', 'error')
      return
    }
    setProcessingAvatar(true)
    try {
      const dataUrl = await compressAvatarFile(picked, 160)
      setAvatarUrl(dataUrl)
      showToast('Avatar photo ready — tap Save profile to apply.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process image.', 'error')
    } finally {
      setProcessingAvatar(false)
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = ''
    }
  }

  function detectBrowserTimezone() {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (detected) {
      setTimezone(detected)
      showToast(`Detected timezone: ${detected}`)
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    const normalizedUsername = username.trim().toLowerCase().replace(/^@+/, '')
    if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
      showToast('Username must be 3–20 lowercase letters, numbers, or underscores.', 'error')
      return
    }
    if (!displayName.trim()) {
      showToast('Display name is required.', 'error')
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

    try {
      await updateMyProfile({
        display_name: displayName.trim(),
        username: normalizedUsername,
        avatar_url: avatarUrl.trim() || null,
        bio: bio.trim() || null,
        love_language: loveLanguage.trim() || null,
        birthday: birthday || null,
        city: city.trim() || null,
        timezone: timezone.trim(),
        quiet_hours_start: quietStart || null,
        quiet_hours_end: quietEnd || null,
      })
      showToast('Your profile is saved.')
    } catch (saveError) {
      showToast(
        saveError instanceof Error ? saveError.message : 'Unable to save your profile.',
        'error',
      )
    }
  }

  async function saveCoupleSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!couple) return
    try {
      await updateCoupleDetails({
        couple_name: coupleName.trim() || null,
        anniversary_date: anniversaryDate || null,
      })
      showToast('Shared couple details saved.')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save couple details.',
        'error',
      )
    }
  }

  async function unpair() {
    setUnpairBusy(true)
    try {
      const { error } = await getSupabaseClient().rpc('unpair_couple')
      if (error) throw error
      await refreshProfile()
      showToast('Your shared space has been dissolved.')
      navigate('/pair', { replace: true })
    } catch (unpairError) {
      showToast(
        unpairError instanceof Error ? unpairError.message : 'Unable to unpair right now.',
        'error',
      )
    } finally {
      setUnpairBusy(false)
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

  const isStandaloneSettingsRoute = location.pathname.includes('/settings')

  return (
    <div className="space-y-4">
      {isStandaloneSettingsRoute ? (
        <div>
          <Link
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-ink dark:hover:text-warm-100"
            to="/app/us"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Us
          </Link>
        </div>
      ) : null}

      {/* Individual Profile Editor */}
      <Card>
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
              Your profile
            </h2>
            <p className="text-sm text-muted">
              Avatar, bio, birthday, love language, and local time.
            </p>
          </div>
        </div>

        <form className="space-y-4" onSubmit={(e) => void saveProfile(e)}>
          {/* Avatar Upload & Preview */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-black/5 bg-app/75 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
            <ProfileAvatar
              profile={{
                display_name: displayName || myProfile?.display_name || '',
                username: username || myProfile?.username || null,
                avatar_url: avatarUrl || null,
              }}
              size="lg"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <input
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleAvatarFilePick(e)}
                ref={avatarFileInputRef}
                type="file"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  busy={processingAvatar}
                  className="min-h-9 px-3.5 py-1.5 text-xs"
                  onClick={() => avatarFileInputRef.current?.click()}
                  type="button"
                  variant="secondary"
                >
                  <Camera className="h-3.5 w-3.5 text-accent" /> Upload photo
                </Button>
                <button
                  className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-warm-100"
                  onClick={() => setShowAvatarUrlInput((v) => !v)}
                  type="button"
                >
                  {showAvatarUrlInput ? 'Hide URL' : 'Paste URL'}
                </button>
                {avatarUrl ? (
                  <button
                    aria-label="Remove avatar"
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-500 transition hover:bg-rose-500/10"
                    onClick={() => setAvatarUrl('')}
                    type="button"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                ) : null}
              </div>
              {showAvatarUrlInput ? (
                <input
                  className="w-full rounded-xl border border-stone-200 bg-white/90 px-3 py-2 text-xs text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/your-photo.jpg"
                  type="url"
                  value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                />
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              autoComplete="name"
              label="Display name"
              maxLength={60}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              value={displayName}
            />
            <Input
              autoCapitalize="none"
              autoComplete="username"
              label="@username"
              maxLength={20}
              onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/^@+/, ''))}
              pattern="[a-zA-Z0-9_]{3,20}"
              required
              value={username}
            />
          </div>

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <div className="flex items-center justify-between">
              <span>Short bio</span>
              <span className="text-xs font-normal text-muted">{bio.length}/300</span>
            </div>
            <textarea
              className="min-h-20 w-full rounded-2xl border border-stone-200 bg-white/80 px-3.5 py-2.5 text-sm font-normal text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={300}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A tiny note about you, favorite comfort snacks, or things that make you smile…"
              value={bio}
            />
          </label>

          {/* Love Language Pills + Custom */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-ink dark:text-warm-100">
              Love language
            </span>
            <div className="flex flex-wrap gap-1.5">
              {LOVE_LANGUAGES.map((lang) => (
                <button
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    loveLanguage === lang
                      ? 'bg-accent text-white'
                      : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                  }`}
                  key={lang}
                  onClick={() => setLoveLanguage(loveLanguage === lang ? '' : lang)}
                  type="button"
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Birthday (optional)"
              onChange={(event) => setBirthday(event.target.value)}
              type="date"
              value={birthday}
            />
            <Input
              autoComplete="address-level2"
              label="City (optional)"
              maxLength={100}
              onChange={(event) => setCity(event.target.value)}
              value={city}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-ink dark:text-warm-100">
                Timezone (IANA)
              </span>
              <button
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                onClick={detectBrowserTimezone}
                type="button"
              >
                <Globe className="h-3 w-3" /> Auto-detect
              </button>
            </div>
            <input
              className="block w-full rounded-2xl border border-stone-200 bg-white/80 px-3.5 py-3 text-base text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              onChange={(event) => setTimezone(event.target.value)}
              required
              value={timezone}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Quiet hours start"
              onChange={(event) => setQuietStart(event.target.value)}
              type="time"
              value={quietStart}
            />
            <Input
              label="Quiet hours end"
              onChange={(event) => setQuietEnd(event.target.value)}
              type="time"
              value={quietEnd}
            />
          </div>

          <Button busy={isSavingProfile} className="w-full" type="submit">
            Save profile
          </Button>
        </form>
      </Card>

      {/* Shared Couple Profile Editor */}
      {couple ? (
        <Card>
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose/20 text-terracotta">
              <Heart className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                Shared couple details
              </h2>
              <p className="text-sm text-muted">
                Visible to both of you and used for your days-together counter.
              </p>
            </div>
          </div>

          <form className="space-y-4" onSubmit={(e) => void saveCoupleSettings(e)}>
            <Input
              label="Couple nickname (optional)"
              maxLength={80}
              onChange={(e) => setCoupleName(e.target.value)}
              placeholder="e.g., Maya & Leo, Cozy Corner…"
              value={coupleName}
            />
            <Input
              label="Anniversary date"
              onChange={(e) => setAnniversaryDate(e.target.value)}
              type="date"
              value={anniversaryDate}
            />
            <Button busy={isSavingCouple} className="w-full" type="submit" variant="secondary">
              Save couple details
            </Button>
          </form>
        </Card>
      ) : null}

      {/* Appearance & Theme */}
      <Card>
        <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
          Make it feel like you
        </h2>
        <p className="mt-1 text-sm text-muted">Your theme is saved on this device.</p>
        <label className="mt-4 block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
          Seasonal preset
          <select
            className="w-full rounded-2xl border border-stone-200 bg-card px-4 py-3 dark:border-white/10"
            onChange={(event) => {
              const value = event.target.value
              if (value === 'cozy' || value === 'winter' || value === 'spring') setPreset(value)
            }}
            value={preset}
          >
            <option value="cozy">Cozy default</option>
            <option value="winter">Winter</option>
            <option value="spring">Spring</option>
          </select>
        </label>
        <div aria-label="Color mode" className="mt-4 grid grid-cols-2 gap-2">
          {(['light', 'dark'] as const).map((theme: ThemeMode) => (
            <button
              aria-pressed={mode === theme}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold ring-1 transition ${
                mode === theme
                  ? 'bg-accent text-white ring-accent'
                  : 'bg-card text-muted ring-black/10 dark:ring-white/10'
              }`}
              key={theme}
              onClick={() => setMode(theme)}
              type="button"
            >
              {theme === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
        <p className="mb-2 mt-5 text-sm font-medium text-ink dark:text-warm-100">Accent palette</p>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['terracotta', 'Terracotta', 'bg-terracotta'],
              ['rose', 'Dusty rose', 'bg-rose'],
              ['sage', 'Sage green', 'bg-sage'],
            ] as const
          ).map(([key, label, swatch]) => (
            <button
              aria-pressed={accent === key}
              className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ring-1 ${
                accent === key ? 'ring-accent' : 'ring-black/10 dark:ring-white/10'
              }`}
              key={key}
              onClick={() => setAccent(key)}
              type="button"
            >
              <span className={`h-3 w-3 rounded-full ${swatch}`} /> {label}
            </button>
          ))}
        </div>
      </Card>

      <PushNotificationCard />

      {couple ? (
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sage/15 text-sage">
              <CalendarCheck2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                Calendar sync
              </h2>
              <p className="text-sm text-muted">
                Connect Apple Calendar & Google Calendar to your shared dates.
              </p>
            </div>
          </div>
          <Button
            className="w-full"
            onClick={() => setCalendarOpen(true)}
            type="button"
            variant="secondary"
          >
            <CalendarCheck2 className="h-4 w-4 text-sage" /> Connect Apple & Google Calendar
          </Button>
        </Card>
      ) : null}

      <Card className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Account</h2>
        {couple ? (
          <Button
            className="w-full"
            onClick={() => setUnpairOpen(true)}
            type="button"
            variant="secondary"
          >
            <Unlink className="h-4 w-4" /> Unpair
          </Button>
        ) : null}
        <Button className="w-full" onClick={() => void logout()} type="button" variant="ghost">
          <LogOut className="h-4 w-4" /> Log out
        </Button>
      </Card>

      {couple ? (
        <CalendarSyncModal
          capsules={capsulesQuery.data ?? []}
          couple={couple}
          milestones={milestonesQuery.data ?? []}
          onClose={() => setCalendarOpen(false)}
          open={calendarOpen}
        />
      ) : null}

      <Modal
        onClose={() => setUnpairOpen(false)}
        open={unpairOpen}
        title="Dissolve your shared space?"
      >
        <p className="text-sm leading-6 text-muted">
          Both of you will be unpaired and the shared space will be removed. This can’t be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <Button
            className="flex-1"
            onClick={() => setUnpairOpen(false)}
            type="button"
            variant="secondary"
          >
            Keep our space
          </Button>
          <Button
            busy={unpairBusy}
            className="flex-1"
            onClick={() => void unpair()}
            type="button"
            variant="danger"
          >
            Dissolve
          </Button>
        </div>
      </Modal>
    </div>
  )
}
