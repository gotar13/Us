import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BatteryCharging,
  Cake,
  CalendarHeart,
  ChevronDown,
  ChevronUp,
  Clock3,
  Heart,
  HeartHandshake,
  MapPin,
  Pencil,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useCoupleProfiles } from '../../hooks/useCoupleProfiles'
import type { Profile } from '../../lib/database.types'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import { triggerGentleHaptic } from '../games/useGames'
import { formatCalendarDate, formatDurationTogether } from '../memories/utils'
import {
  areTimezonesDifferent,
  BATTERY_QUICK_PRESETS,
  COUPLE_MOODS,
  CURRENT_ACTIVITIES,
  deriveBatteryLabelId,
  findActivityMeta,
  findBatteryLabelMeta,
  findCoupleMoodMeta,
  findMoodMeta,
  findNeedMeta,
  formatLocalTimeInZone,
  formatRelativeTimeAgo,
  getBatteryVisualTone,
  INDIVIDUAL_MOODS,
  NEEDS_RIGHT_NOW,
  SOCIAL_BATTERY_LABELS,
} from './profileOptions'

interface ProfileAvatarProps {
  profile: Pick<Profile, 'display_name' | 'username' | 'avatar_url'> | null
  size?: 'sm' | 'md' | 'lg'
  ringClassName?: string
}

export function ProfileAvatar({
  profile,
  size = 'md',
  ringClassName = 'ring-2 ring-white/80 dark:ring-white/15',
}: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [profile?.avatar_url])

  const label = (profile?.display_name || profile?.username || '?').trim()
  const initial = (label[0] || '?').toUpperCase()

  const dims =
    size === 'lg'
      ? 'h-16 w-16 text-xl'
      : size === 'sm'
        ? 'h-10 w-10 text-sm'
        : 'h-13 w-13 text-base'

  const pixelClass = size === 'md' ? 'h-12 w-12 text-base' : dims

  if (profile?.avatar_url && !failed) {
    return (
      <img
        alt={`${label} avatar`}
        className={`${pixelClass} shrink-0 rounded-full object-cover shadow-sm ${ringClassName}`}
        onError={() => setFailed(true)}
        src={profile.avatar_url}
      />
    )
  }

  return (
    <span
      aria-label={label}
      className={`${pixelClass} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-rose/35 via-terracotta/25 to-sage/25 font-display font-semibold text-ink shadow-sm dark:text-warm-100 ${ringClassName}`}
    >
      {initial}
    </span>
  )
}

function SocialBatteryMeter({
  battery,
  labelId,
  interactive = false,
  onQuickSelect,
}: {
  battery: number | null
  labelId: string | null
  interactive?: boolean
  onQuickSelect?: () => void
}) {
  const pct = Math.max(0, Math.min(100, battery ?? 75))
  const labelMeta = findBatteryLabelMeta(labelId, pct)
  const tone = getBatteryVisualTone(pct)

  const Wrapper = interactive ? 'button' : 'div'

  return (
    <Wrapper
      {...(interactive
        ? {
            onClick: onQuickSelect,
            type: 'button' as const,
            'aria-label': `Social battery ${pct}%, tap to adjust`,
          }
        : {})}
      className={`w-full rounded-2xl border border-black/5 bg-black/[0.025] p-3.5 text-left dark:border-white/10 dark:bg-white/[0.035] ${
        interactive
          ? 'transition hover:border-accent/35 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <BatteryCharging className={`h-3.5 w-3.5 ${tone.textClass}`} />
          Social battery
        </span>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone.badgeClass}`}>
            {labelMeta.emoji} {labelMeta.label}
          </span>
          <span className="font-display text-sm font-semibold tabular-nums text-ink dark:text-warm-100">
            {pct}%
          </span>
        </div>
      </div>

      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10">
        <motion.div
          animate={{ width: `${pct}%` }}
          className={`h-full rounded-full ${tone.barClass}`}
          initial={false}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        />
      </div>
    </Wrapper>
  )
}

export function RelationshipPage() {
  const {
    myProfile,
    partnerProfile,
    couple,
    isPaired,
    isSavingStatus,
    isSavingCouple,
    updateMyStatus,
    updateCoupleMood,
  } = useCoupleProfiles()
  const { showToast } = useToast()

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  // Quick Couple Mood Modal state
  const [coupleMoodModalOpen, setCoupleMoodModalOpen] = useState(false)
  const [draftCoupleMood, setDraftCoupleMood] = useState<string>('')
  const [draftCoupleNote, setDraftCoupleNote] = useState<string>('')

  // Quick My Status Modal state
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [draftMood, setDraftMood] = useState<string>('')
  const [draftMoodNote, setDraftMoodNote] = useState<string>('')
  const [draftBattery, setDraftBattery] = useState<number>(75)
  const [draftBatteryLabel, setDraftBatteryLabel] = useState<string>('charged')
  const [draftActivity, setDraftActivity] = useState<string>('')
  const [draftNeed, setDraftNeed] = useState<string>('')

  // Inline quick battery drawer toggle on Your Live Card
  const [quickBatteryOpen, setQuickBatteryOpen] = useState(false)
  const [liveSliderBattery, setLiveSliderBattery] = useState<number>(75)

  // Warmth ping busy state
  const [sendingWarmth, setSendingWarmth] = useState(false)

  // Expandable About / Profile Details section
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [detailsTab, setDetailsTab] = useState<'partner' | 'me'>(
    partnerProfile ? 'partner' : 'me',
  )

  useEffect(() => {
    if (partnerProfile && detailsTab === 'me') {
      // Keep user choice once selected; default to partner on initial pair load
    } else if (!partnerProfile) {
      setDetailsTab('me')
    }
  }, [partnerProfile, detailsTab])

  useEffect(() => {
    setLiveSliderBattery(myProfile?.social_battery ?? 75)
  }, [myProfile?.social_battery])

  const myFirstName = myProfile?.display_name?.trim().split(' ')[0] || 'You'
  const partnerFirstName = partnerProfile?.display_name?.trim().split(' ')[0] || 'Partner'

  const anniversaryStats = useMemo(
    () => (couple?.anniversary_date ? formatDurationTogether(couple.anniversary_date) : null),
    [couple?.anniversary_date],
  )

  const coupleMoodMeta = useMemo(
    () => findCoupleMoodMeta(couple?.couple_mood),
    [couple?.couple_mood],
  )

  const coupleMoodAuthor = useMemo(() => {
    if (!couple?.couple_mood_updated_by) return null
    if (couple.couple_mood_updated_by === myProfile?.id) return 'you'
    if (couple.couple_mood_updated_by === partnerProfile?.id) return partnerFirstName
    return 'your space'
  }, [couple?.couple_mood_updated_by, myProfile?.id, partnerProfile?.id, partnerFirstName])

  const partnerDiffTz = areTimezonesDifferent(
    myProfile?.timezone,
    partnerProfile?.timezone,
    nowMs,
  )
  const partnerLocalTime = formatLocalTimeInZone(partnerProfile?.timezone, nowMs)
  const myLocalTime = formatLocalTimeInZone(myProfile?.timezone, nowMs)

  function openCoupleMoodEditor() {
    setDraftCoupleMood(couple?.couple_mood ?? 'in_sync')
    setDraftCoupleNote(couple?.couple_mood_note ?? '')
    setCoupleMoodModalOpen(true)
  }

  function openMyStatusEditor() {
    const pct = myProfile?.social_battery ?? 75
    setDraftMood(myProfile?.individual_mood ?? '')
    setDraftMoodNote(myProfile?.individual_mood_note ?? '')
    setDraftBattery(pct)
    setDraftBatteryLabel(myProfile?.social_battery_label || deriveBatteryLabelId(pct))
    setDraftActivity(myProfile?.current_activity ?? '')
    setDraftNeed(myProfile?.need_right_now ?? '')
    setStatusModalOpen(true)
  }

  async function handleSaveCoupleMood(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await updateCoupleMood({
        couple_mood: draftCoupleMood || null,
        couple_mood_note: draftCoupleNote.trim() || null,
      })
      triggerGentleHaptic(14)
      const meta = findCoupleMoodMeta(draftCoupleMood)
      if (meta) {
        notifyPartnerPush({
          title: `${meta.emoji} Our vibe: ${meta.label}`,
          body: draftCoupleNote.trim()
            ? `${myFirstName}: “${draftCoupleNote.trim()}”`
            : `${myFirstName} updated your shared couple mood.`,
          url: '/app/us',
          tag: 'us-couple-mood',
        })
      }
      setCoupleMoodModalOpen(false)
      showToast('Updated your shared vibe ♡')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update couple mood.', 'error')
    }
  }

  async function handleSaveMyStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await updateMyStatus({
        individual_mood: draftMood || null,
        individual_mood_note: draftMoodNote.trim() || null,
        social_battery: draftBattery,
        social_battery_label: draftBatteryLabel || deriveBatteryLabelId(draftBattery),
        current_activity: draftActivity || null,
        need_right_now: draftNeed || null,
      })
      triggerGentleHaptic(14)
      setStatusModalOpen(false)
      showToast('Your live status is updated.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update your status.', 'error')
    }
  }

  async function handleQuickBatterySave(nextValue: number, explicitLabel?: string) {
    setLiveSliderBattery(nextValue)
    const label = explicitLabel || deriveBatteryLabelId(nextValue)
    try {
      await updateMyStatus({
        social_battery: nextValue,
        social_battery_label: label,
      })
      triggerGentleHaptic(10)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save social battery.', 'error')
    }
  }

  async function sendLittleWarmth() {
    if (!couple || !myProfile || !partnerProfile || sendingWarmth) return
    setSendingWarmth(true)
    try {
      const partnerNeed = findNeedMeta(partnerProfile.need_right_now)
      const tailoredMessage = partnerNeed
        ? `Saw your status (${partnerNeed.label.toLowerCase()}) — sending extra warmth ♡`
        : 'Checking in on your heart and sending a little warmth ♡'

      const { error } = await getSupabaseClient().from('pings').insert({
        couple_id: couple.id,
        sender_id: myProfile.id,
        type: 'thinking_of_you',
        message: tailoredMessage,
      })
      if (error) {
        console.error('[RelationshipPage] Warmth ping insert error:', error)
        throw error
      }

      triggerGentleHaptic([12, 30, 14])
      notifyPartnerPush({
        title: `${myFirstName} sent you a little warmth ♡`,
        body: tailoredMessage,
        url: '/app/us',
        tag: 'us-warmth-checkin',
      })
      showToast(`Sent a little warmth to ${partnerFirstName} ♡`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send warmth right now.', 'error')
    } finally {
      setSendingWarmth(false)
    }
  }

  // Derived metadata for Partner & My Live Cards
  const partnerMood = findMoodMeta(partnerProfile?.individual_mood)
  const partnerActivity = findActivityMeta(partnerProfile?.current_activity)
  const partnerNeed = findNeedMeta(partnerProfile?.need_right_now)
  const partnerUpdatedAgo = formatRelativeTimeAgo(
    partnerProfile?.status_updated_at || partnerProfile?.updated_at,
    nowMs,
  )

  const myMood = findMoodMeta(myProfile?.individual_mood)
  const myActivity = findActivityMeta(myProfile?.current_activity)
  const myNeed = findNeedMeta(myProfile?.need_right_now)
  const myUpdatedAgo = formatRelativeTimeAgo(
    myProfile?.status_updated_at || myProfile?.updated_at,
    nowMs,
  )

  const inspectedProfile =
    detailsTab === 'partner' && partnerProfile ? partnerProfile : myProfile

  return (
    <div className="space-y-4">
      {/* ===================================================================== */}
      {/* 1. COUPLE HEADER CARD (with graceful unpaired fallback)               */}
      {/* ===================================================================== */}
      {isPaired && couple && partnerProfile ? (
        <Card className="overflow-hidden border-0 bg-gradient-to-br from-terracotta/18 via-card to-plum/12">
          <div className="flex items-start justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-accent">
              <Sparkles className="h-3.5 w-3.5" /> Shared heartbeat
            </p>
            <Link
              aria-label="Edit profile and settings"
              className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-black/[0.08] dark:bg-white/10 dark:text-warm-100 dark:hover:bg-white/15"
              to="/app/us/settings"
            >
              <Settings className="h-3.5 w-3.5" /> Settings
            </Link>
          </div>

          {/* Side-by-Side Avatars + Connection Indicator */}
          <div className="mt-4 flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-3">
              <ProfileAvatar
                profile={myProfile}
                ringClassName="ring-2 ring-accent/35"
                size="lg"
              />
              <span
                aria-hidden="true"
                className="grid h-9 w-9 place-items-center rounded-full bg-accent/15 text-accent shadow-sm"
              >
                <Heart className="h-4 w-4 fill-current" />
              </span>
              <ProfileAvatar
                profile={partnerProfile}
                ringClassName="ring-2 ring-rose/45"
                size="lg"
              />
            </div>

            <h2 className="mt-3 break-words font-display text-2xl font-semibold text-ink dark:text-warm-100">
              {couple.couple_name?.trim() || `${myFirstName} & ${partnerFirstName}`}
            </h2>

            {anniversaryStats ? (
              <p className="mt-1 inline-flex flex-wrap items-center justify-center gap-1.5 text-sm text-muted">
                <CalendarHeart className="h-4 w-4 text-terracotta" />
                <span>
                  Together for{' '}
                  <strong className="font-semibold text-ink dark:text-warm-100">
                    {anniversaryStats.totalDays.toLocaleString()}{' '}
                    {anniversaryStats.totalDays === 1 ? 'day' : 'days'}
                  </strong>
                </span>
                <span aria-hidden="true">•</span>
                <span>Since {formatCalendarDate(couple.anniversary_date)}</span>
              </p>
            ) : (
              <Link
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                to="/app/us/settings"
              >
                <CalendarHeart className="h-3.5 w-3.5" /> Add your anniversary date
              </Link>
            )}
          </div>

          {/* Interactive Shared Couple Mood Pill / Banner */}
          <button
            className="mt-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-black/6 bg-card/85 px-4 py-3.5 text-left shadow-sm transition hover:border-accent/40 dark:border-white/10 dark:bg-white/[0.05]"
            onClick={openCoupleMoodEditor}
            type="button"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Couple mood
                </span>
                {couple.couple_mood_updated_at ? (
                  <span className="text-[11px] text-muted">
                    • {coupleMoodAuthor ? `by ${coupleMoodAuthor} ` : ''}
                    {formatRelativeTimeAgo(couple.couple_mood_updated_at, nowMs)}
                  </span>
                ) : null}
              </div>

              {coupleMoodMeta ? (
                <p className="mt-1 font-display text-base font-semibold text-ink dark:text-warm-100">
                  {coupleMoodMeta.emoji} {coupleMoodMeta.label}
                </p>
              ) : (
                <p className="mt-1 text-sm font-medium text-muted">
                  Tap to set your shared vibe right now ♡
                </p>
              )}

              {couple.couple_mood_note ? (
                <p className="mt-0.5 break-words text-xs italic leading-5 text-muted">
                  “{couple.couple_mood_note}”
                </p>
              ) : null}
            </div>

            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
              <Pencil className="h-4 w-4" />
            </span>
          </button>
        </Card>
      ) : (
        /* Graceful fallback when not yet paired */
        <Card className="space-y-4 bg-gradient-to-br from-sage/15 via-card to-rose/12">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <ProfileAvatar profile={myProfile} size="lg" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                  Your profile
                </p>
                <h2 className="truncate font-display text-2xl font-semibold text-ink dark:text-warm-100">
                  {myProfile?.display_name || 'Your corner'}
                </h2>
                {myProfile?.username ? (
                  <p className="truncate text-sm text-muted">@{myProfile.username}</p>
                ) : null}
              </div>
            </div>
            <Link
              className="inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1.5 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
              to="/app/us/settings"
            >
              <Settings className="h-3.5 w-3.5" /> Settings
            </Link>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-sage/25 bg-sage/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-sage" />
              <div>
                <p className="text-sm font-semibold text-ink dark:text-warm-100">
                  Pair with your partner to unlock shared live moods
                </p>
                <p className="mt-0.5 text-xs leading-5 text-muted">
                  You can already customize your status, social battery, and profile below.
                </p>
              </div>
            </div>
            <Link
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-2xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-95"
              to="/pair"
            >
              Connect partner
            </Link>
          </div>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* 2. PARTNER'S LIVE CARD (Read-Only, Real-Time)                         */}
      {/* ===================================================================== */}
      {partnerProfile ? (
        <Card className="space-y-4 border border-rose/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <ProfileAvatar
                profile={partnerProfile}
                ringClassName="ring-2 ring-rose/35"
                size="md"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-display text-lg font-semibold text-ink dark:text-warm-100">
                    {partnerProfile.display_name || partnerFirstName}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sage/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sage">
                    <span className="h-1.5 w-1.5 rounded-full bg-sage" /> Live
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  {partnerProfile.username ? <span>@{partnerProfile.username}</span> : null}
                  {partnerLocalTime ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-3 w-3 text-sage" />
                      {partnerLocalTime}
                      {partnerDiffTz ? ` (${partnerProfile.timezone})` : ''}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {partnerUpdatedAgo ? (
              <span className="shrink-0 text-[11px] text-muted">
                Updated {partnerUpdatedAgo}
              </span>
            ) : null}
          </div>

          {/* Individual Mood */}
          <div className="rounded-2xl bg-gradient-to-br from-rose/12 via-black/[0.02] to-transparent p-3.5 dark:from-rose/10 dark:via-white/[0.03]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Current mood
            </p>
            {partnerMood ? (
              <p className="mt-1 font-display text-lg font-semibold text-ink dark:text-warm-100">
                {partnerMood.emoji} {partnerMood.label}
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted">{partnerFirstName} hasn’t set a mood yet</p>
            )}
            {partnerProfile.individual_mood_note ? (
              <p className="mt-1 break-words text-sm italic leading-6 text-ink/85 dark:text-warm-100/85">
                “{partnerProfile.individual_mood_note}”
              </p>
            ) : null}
          </div>

          {/* Social Battery Meter */}
          <SocialBatteryMeter
            battery={partnerProfile.social_battery}
            labelId={partnerProfile.social_battery_label}
          />

          {/* Current Activity & What They Need Right Now */}
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-black/[0.04] px-3 py-1.5 text-xs font-medium text-ink dark:bg-white/10 dark:text-warm-100">
              <span className="text-muted">Currently:</span>{' '}
              {partnerActivity ? (
                <strong className="font-semibold">
                  {partnerActivity.emoji} {partnerActivity.label}
                </strong>
              ) : (
                <span className="text-muted">Not set</span>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-accent/12 px-3 py-1.5 text-xs font-medium text-ink dark:text-warm-100">
              <span className="text-accent">Needs:</span>{' '}
              {partnerNeed ? (
                <strong className="font-semibold text-accent">
                  {partnerNeed.emoji} {partnerNeed.label}
                </strong>
              ) : (
                <span className="text-muted">Open to anything</span>
              )}
            </span>
          </div>

          {/* Quick Warmth Reaction Button */}
          <div className="border-t border-black/5 pt-3 dark:border-white/10">
            <Button
              busy={sendingWarmth}
              className="w-full"
              onClick={() => void sendLittleWarmth()}
              type="button"
              variant="secondary"
            >
              <Send className="h-4 w-4 text-terracotta" />
              <span>Send {partnerFirstName} a little warmth ♡</span>
            </Button>
          </div>
        </Card>
      ) : null}

      {/* ===================================================================== */}
      {/* 3. YOUR OWN LIVE CARD (Interactive / Editable, Mirroring Partner)     */}
      {/* ===================================================================== */}
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar
              profile={myProfile}
              ringClassName="ring-2 ring-accent/35"
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-display text-lg font-semibold text-ink dark:text-warm-100">
                  {myProfile?.display_name || 'You'}
                </h3>
                <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                  You
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                {myProfile?.username ? <span>@{myProfile.username}</span> : null}
                {myLocalTime ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3 w-3 text-accent" />
                    {myLocalTime}
                  </span>
                ) : null}
                {myUpdatedAgo ? <span>• {myUpdatedAgo}</span> : null}
              </div>
            </div>
          </div>

          <Button
            className="min-h-9 shrink-0 px-3.5 py-1.5 text-xs"
            onClick={openMyStatusEditor}
            type="button"
            variant="secondary"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
            <span>Check in</span>
          </Button>
        </div>

        {/* Tappable Mood Block */}
        <button
          className="block w-full rounded-2xl border border-black/5 bg-gradient-to-br from-accent/10 via-black/[0.02] to-transparent p-3.5 text-left transition hover:border-accent/35 dark:border-white/10 dark:from-accent/12 dark:via-white/[0.03]"
          onClick={openMyStatusEditor}
          type="button"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Your mood
            </span>
            <span className="text-xs font-semibold text-accent">Tap to edit</span>
          </div>
          {myMood ? (
            <p className="mt-1 font-display text-lg font-semibold text-ink dark:text-warm-100">
              {myMood.emoji} {myMood.label}
            </p>
          ) : (
            <p className="mt-1 text-sm font-medium text-muted">
              How are you feeling right now?
            </p>
          )}
          {myProfile?.individual_mood_note ? (
            <p className="mt-1 break-words text-sm italic leading-6 text-ink/85 dark:text-warm-100/85">
              “{myProfile.individual_mood_note}”
            </p>
          ) : null}
        </button>

        {/* Tappable Social Battery Meter + Inline Quick Slider Drawer */}
        <div className="space-y-2">
          <SocialBatteryMeter
            battery={liveSliderBattery}
            interactive
            labelId={myProfile?.social_battery_label ?? null}
            onQuickSelect={() => setQuickBatteryOpen((open) => !open)}
          />

          {quickBatteryOpen ? (
            <div className="space-y-3 rounded-2xl border border-accent/25 bg-app/75 p-3.5 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink dark:text-warm-100">
                  Quick battery adjust: {liveSliderBattery}%
                </span>
                <button
                  className="font-medium text-muted hover:text-ink dark:hover:text-warm-100"
                  onClick={() => setQuickBatteryOpen(false)}
                  type="button"
                >
                  Done
                </button>
              </div>

              <input
                aria-label="Your social battery percentage"
                className="h-2 w-full cursor-pointer accent-[#bd705d]"
                max={100}
                min={0}
                onChange={(e) => setLiveSliderBattery(Number(e.target.value))}
                onMouseUp={() => void handleQuickBatterySave(liveSliderBattery)}
                onTouchEnd={() => void handleQuickBatterySave(liveSliderBattery)}
                step={5}
                type="range"
                value={liveSliderBattery}
              />

              <div className="grid grid-cols-4 gap-1.5">
                {BATTERY_QUICK_PRESETS.map((preset) => (
                  <button
                    className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                      Math.abs(liveSliderBattery - preset.value) <= 6
                        ? 'bg-accent text-white shadow-sm'
                        : 'bg-card text-muted ring-1 ring-black/8 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
                    }`}
                    disabled={isSavingStatus}
                    key={preset.title}
                    onClick={() => void handleQuickBatterySave(preset.value, preset.labelId)}
                    type="button"
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Tappable Current Activity & Needs Chips */}
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex items-center gap-1.5 rounded-2xl bg-black/[0.04] px-3 py-1.5 text-xs font-medium text-ink transition hover:ring-1 hover:ring-accent/40 dark:bg-white/10 dark:text-warm-100"
            onClick={openMyStatusEditor}
            type="button"
          >
            <span className="text-muted">Currently:</span>{' '}
            {myActivity ? (
              <strong className="font-semibold">
                {myActivity.emoji} {myActivity.label}
              </strong>
            ) : (
              <span className="text-accent">+ Add activity</span>
            )}
          </button>

          <button
            className="inline-flex items-center gap-1.5 rounded-2xl bg-accent/12 px-3 py-1.5 text-xs font-medium text-ink transition hover:ring-1 hover:ring-accent/45 dark:text-warm-100"
            onClick={openMyStatusEditor}
            type="button"
          >
            <span className="text-accent">Need right now:</span>{' '}
            {myNeed ? (
              <strong className="font-semibold text-accent">
                {myNeed.emoji} {myNeed.label}
              </strong>
            ) : (
              <span className="text-accent">+ Share what helps</span>
            )}
          </button>
        </div>
      </Card>

      {/* ===================================================================== */}
      {/* 4. PROFILE DETAILS & SETTINGS LINK (Expandable + Tabbed)              */}
      {/* ===================================================================== */}
      <Card className="space-y-4">
        <button
          aria-expanded={detailsOpen}
          className="flex w-full items-center justify-between gap-3 text-left"
          onClick={() => setDetailsOpen((v) => !v)}
          type="button"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sage/15 text-sage">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                Little details & keepsakes
              </h3>
              <p className="text-xs text-muted">
                Bios, love languages, birthdays & shared dates
              </p>
            </div>
          </div>
          {detailsOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
          )}
        </button>

        {detailsOpen ? (
          <div className="space-y-4 pt-1">
            {partnerProfile ? (
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/[0.04] p-1 dark:bg-white/[0.06]">
                <button
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    detailsTab === 'partner'
                      ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                      : 'text-muted hover:text-ink dark:hover:text-warm-100'
                  }`}
                  onClick={() => setDetailsTab('partner')}
                  type="button"
                >
                  {partnerFirstName}’s profile
                </button>
                <button
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    detailsTab === 'me'
                      ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                      : 'text-muted hover:text-ink dark:hover:text-warm-100'
                  }`}
                  onClick={() => setDetailsTab('me')}
                  type="button"
                >
                  Your profile
                </button>
              </div>
            ) : null}

            <div className="space-y-3 rounded-2xl bg-app/75 p-4 dark:bg-white/[0.03]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Bio & personal note
                </p>
                <p className="mt-1 break-words text-sm leading-6 text-ink dark:text-warm-100">
                  {inspectedProfile?.bio?.trim() || 'No bio note written yet.'}
                </p>
              </div>

              <div className="grid gap-3 border-t border-black/5 pt-3 dark:border-white/10 sm:grid-cols-2">
                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <Heart className="h-3 w-3 text-terracotta" /> Love language
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-ink dark:text-warm-100">
                    {inspectedProfile?.love_language?.trim() || 'Not added yet'}
                  </p>
                </div>

                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <Cake className="h-3 w-3 text-accent" /> Birthday
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-ink dark:text-warm-100">
                    {inspectedProfile?.birthday
                      ? formatCalendarDate(inspectedProfile.birthday)
                      : 'Not added yet'}
                  </p>
                </div>

                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <MapPin className="h-3 w-3 text-sage" /> City & timezone
                  </p>
                  <p className="mt-0.5 break-words text-sm font-medium text-ink dark:text-warm-100">
                    {inspectedProfile?.city
                      ? `${inspectedProfile.city} (${inspectedProfile.timezone})`
                      : inspectedProfile?.timezone || 'UTC'}
                  </p>
                </div>

                {couple ? (
                  <div>
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <CalendarHeart className="h-3 w-3 text-terracotta" /> Anniversary
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-ink dark:text-warm-100">
                      {couple.anniversary_date
                        ? formatCalendarDate(couple.anniversary_date)
                        : 'Not set yet'}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <Link
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-card px-5 py-3 text-sm font-semibold text-ink ring-1 ring-black/8 transition hover:bg-black/[0.03] dark:bg-white/[0.06] dark:text-warm-100 dark:ring-white/12 dark:hover:bg-white/10"
              to="/app/us/settings"
            >
              <Settings className="h-4 w-4 text-accent" />
              <span>Edit avatar, profile, anniversary & app settings</span>
            </Link>
          </div>
        ) : null}
      </Card>

      {/* ===================================================================== */}
      {/* MODAL 1: QUICK EDIT SHARED COUPLE MOOD                                */}
      {/* ===================================================================== */}
      <Modal
        onClose={() => setCoupleMoodModalOpen(false)}
        open={coupleMoodModalOpen}
        title="Update your shared vibe"
      >
        <form className="space-y-4" onSubmit={(e) => void handleSaveCoupleMood(e)}>
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Shared couple mood
            </span>
            <div className="grid grid-cols-2 gap-2">
              {COUPLE_MOODS.map((item) => (
                <button
                  className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                    draftCoupleMood === item.id
                      ? 'bg-accent text-white shadow-sm'
                      : 'bg-black/[0.04] text-ink hover:bg-black/[0.07] dark:bg-white/10 dark:text-warm-100'
                  }`}
                  key={item.id}
                  onClick={() => setDraftCoupleMood(item.id)}
                  type="button"
                >
                  <span className="text-base">{item.emoji}</span>
                  <span className="min-w-0 truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span>Shared note (optional)</span>
            <input
              className="w-full rounded-2xl border border-stone-200 bg-white/85 px-4 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={160}
              onChange={(e) => setDraftCoupleNote(e.target.value)}
              placeholder="e.g., Counting down to Friday pizza night…"
              value={draftCoupleNote}
            />
          </label>

          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={() => setCoupleMoodModalOpen(false)}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <Button busy={isSavingCouple} className="flex-1" type="submit">
              Save shared vibe
            </Button>
          </div>
        </form>
      </Modal>

      {/* ===================================================================== */}
      {/* MODAL 2: QUICK EDIT YOUR LIVE STATUS                                  */}
      {/* ===================================================================== */}
      <Modal
        onClose={() => setStatusModalOpen(false)}
        open={statusModalOpen}
        title="Your live check-in"
      >
        <form className="space-y-5" onSubmit={(e) => void handleSaveMyStatus(e)}>
          {/* Individual Mood Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                How are you feeling?
              </span>
              {draftMood ? (
                <button
                  className="text-xs font-medium text-muted hover:text-ink dark:hover:text-warm-100"
                  onClick={() => setDraftMood('')}
                  type="button"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {INDIVIDUAL_MOODS.map((item) => (
                <button
                  className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-left text-xs font-semibold transition ${
                    draftMood === item.id
                      ? 'bg-accent text-white shadow-sm'
                      : 'bg-black/[0.04] text-ink hover:bg-black/[0.07] dark:bg-white/10 dark:text-warm-100'
                  }`}
                  key={item.id}
                  onClick={() => setDraftMood(item.id)}
                  type="button"
                >
                  <span className="text-base">{item.emoji}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Mood Note */}
          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span>Short status note (optional)</span>
            <input
              className="w-full rounded-2xl border border-stone-200 bg-white/85 px-3.5 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={150}
              onChange={(e) => setDraftMoodNote(e.target.value)}
              placeholder="buried in assignments, send hugs…"
              value={draftMoodNote}
            />
          </label>

          {/* Social Battery Slider + Quick Presets + Label Pills */}
          <div className="space-y-2.5 rounded-2xl border border-black/5 bg-black/[0.025] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Social battery
              </span>
              <span className="font-display text-base font-semibold text-ink dark:text-warm-100">
                {draftBattery}%
              </span>
            </div>

            <input
              aria-label="Social battery slider"
              className="h-2 w-full cursor-pointer accent-[#bd705d]"
              max={100}
              min={0}
              onChange={(e) => {
                const next = Number(e.target.value)
                setDraftBattery(next)
                setDraftBatteryLabel(deriveBatteryLabelId(next))
              }}
              step={1}
              type="range"
              value={draftBattery}
            />

            <div className="grid grid-cols-4 gap-1.5">
              {BATTERY_QUICK_PRESETS.map((preset) => (
                <button
                  className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                    draftBattery === preset.value
                      ? 'bg-accent text-white'
                      : 'bg-card text-muted ring-1 ring-black/8 dark:ring-white/10'
                  }`}
                  key={preset.title}
                  onClick={() => {
                    setDraftBattery(preset.value)
                    setDraftBatteryLabel(preset.labelId)
                  }}
                  type="button"
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {SOCIAL_BATTERY_LABELS.map((b) => (
                <button
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    draftBatteryLabel === b.id
                      ? 'bg-ink text-white dark:bg-warm-100 dark:text-stone-900'
                      : 'bg-black/[0.04] text-muted dark:bg-white/10'
                  }`}
                  key={b.id}
                  onClick={() => setDraftBatteryLabel(b.id)}
                  type="button"
                >
                  {b.emoji} {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Current Activity */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Currently doing
              </span>
              {draftActivity ? (
                <button
                  className="text-xs font-medium text-muted hover:text-ink dark:hover:text-warm-100"
                  onClick={() => setDraftActivity('')}
                  type="button"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CURRENT_ACTIVITIES.map((act) => (
                <button
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    draftActivity === act.id
                      ? 'bg-accent text-white'
                      : 'bg-black/[0.04] text-ink dark:bg-white/10 dark:text-warm-100'
                  }`}
                  key={act.id}
                  onClick={() => setDraftActivity(act.id)}
                  type="button"
                >
                  {act.emoji} {act.label}
                </button>
              ))}
            </div>
          </div>

          {/* What I Need Right Now */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                What I need right now
              </span>
              {draftNeed ? (
                <button
                  className="text-xs font-medium text-muted hover:text-ink dark:hover:text-warm-100"
                  onClick={() => setDraftNeed('')}
                  type="button"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {NEEDS_RIGHT_NOW.map((need) => (
                <button
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    draftNeed === need.id
                      ? 'bg-accent text-white'
                      : 'bg-black/[0.04] text-ink dark:bg-white/10 dark:text-warm-100'
                  }`}
                  key={need.id}
                  onClick={() => setDraftNeed(need.id)}
                  type="button"
                >
                  {need.emoji} {need.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              className="flex-1"
              onClick={() => setStatusModalOpen(false)}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <Button busy={isSavingStatus} className="flex-1" type="submit">
              Save status
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
