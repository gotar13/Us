import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BellRing,
  CalendarHeart,
  Camera,
  Clock3,
  Gamepad2,
  Heart,
  Hourglass,
  MailOpen,
  MapPin,
  MapPinned,
  MessageCircleHeart,
  Sparkles,
  X,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { useRealtime } from '../../hooks/useRealtime'
import { useToast } from '../../components/ui/Toast'
import {
  getCurrentPushSubscription,
  isPushConfigured,
  isPushSupported,
  notifyPartnerPush,
  subscribeToPush,
} from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import {
  useInsideJokes,
  useMemoriesRealtime,
  useMemoryPlaces,
  useMilestones,
  usePolaroids,
  useTimeCapsules,
} from '../memories/useMemories'
import {
  formatCalendarDate,
  formatDurationTogether,
  formatRelativeDaysLabel,
  getCountdownParts,
  getNextAnnualOccurrence,
} from '../memories/utils'
import { WorldMap } from '../memories/WorldMap'
import type { LittleGameId } from '../../types'
import { isMyActionNeeded, LITTLE_GAME_MAP } from '../games/little-games/registry'
import {
  useGameSessions,
  useGamesRealtime,
  useKnowMeRounds,
  useWatchPartyMatches,
} from '../games/useGames'

export function DailyPage() {
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()
  const { showToast } = useToast()
  const [sending, setSending] = useState(false)
  const [heartId, setHeartId] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [showPushPrompt, setShowPushPrompt] = useState(false)
  const [enablingPush, setEnablingPush] = useState(false)

  useEffect(() => {
    if (!isPushSupported() || !isPushConfigured) return
    if (window.localStorage.getItem('us_push_prompt_dismissed') === '1') return
    let active = true
    void (async () => {
      const sub = await getCurrentPushSubscription()
      if (active && !sub) {
        setShowPushPrompt(true)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const milestonesQuery = useMilestones(coupleId)
  const polaroidsQuery = usePolaroids(coupleId, couple?.media_encryption_key)
  const placesQuery = useMemoryPlaces(coupleId)
  const jokesQuery = useInsideJokes(coupleId)
  const capsulesQuery = useTimeCapsules(coupleId)
  const gameSessionsQuery = useGameSessions(coupleId)
  const knowMeRoundsQuery = useKnowMeRounds(coupleId)
  const watchMatchesQuery = useWatchPartyMatches(coupleId)

  useMemoriesRealtime(coupleId)
  useGamesRealtime(coupleId)

  const onPing = useCallback((change: { new: Record<string, unknown> }) => {
    const senderId = change.new.sender_id
    if (typeof senderId === 'string' && senderId !== user?.id) {
      setHeartId((id) => id + 1)
    }
  }, [user?.id])

  useRealtime('pings', Boolean(coupleId), onPing, coupleId ? `couple_id=eq.${coupleId}` : undefined)

  // Tick every second when an active reunion countdown is displayed, else every 30s for partner clock
  const hasFutureReunion = Boolean(
    couple?.next_reunion_at && new Date(couple.next_reunion_at).getTime() > nowMs,
  )

  useEffect(() => {
    const intervalMs = hasFutureReunion ? 1000 : 30000
    const timer = window.setInterval(() => setNowMs(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [hasFutureReunion])

  const reunionParts = useMemo(
    () => (couple?.next_reunion_at ? getCountdownParts(couple.next_reunion_at, nowMs) : null),
    [couple?.next_reunion_at, nowMs],
  )

  const anniversarySummary = useMemo(
    () => (couple?.anniversary_date ? formatDurationTogether(couple.anniversary_date) : null),
    [couple?.anniversary_date],
  )

  const nextMilestone = useMemo(() => {
    const items = milestonesQuery.data ?? []
    const upcoming = items
      .map((item) => ({
        item,
        effectiveTime: item.is_recurring
          ? getNextAnnualOccurrence(item.target_date).getTime()
          : new Date(item.target_date).getTime(),
      }))
      .filter((entry) => entry.effectiveTime >= nowMs - 86400000)
      .sort((a, b) => a.effectiveTime - b.effectiveTime)
    return upcoming[0]?.item ?? null
  }, [milestonesQuery.data, nowMs])

  const recentPolaroids = useMemo(() => (polaroidsQuery.data ?? []).slice(0, 3), [polaroidsQuery.data])
  const places = placesQuery.data ?? []
  const jokes = jokesQuery.data ?? []
  const capsules = capsulesQuery.data ?? []

  const dailyJoke = useMemo(() => {
    if (jokes.length === 0) return null
    const dayIndex = Math.floor(Date.now() / 86400000) % jokes.length
    return jokes[dayIndex] ?? jokes[0]
  }, [jokes])

  const readyCapsules = useMemo(
    () => capsules.filter((c) => !c.opened_at && new Date(c.unlock_at).getTime() <= nowMs),
    [capsules, nowMs],
  )

  const nextSealedCapsule = useMemo(
    () =>
      capsules
        .filter((c) => !c.opened_at && new Date(c.unlock_at).getTime() > nowMs)
        .sort((a, b) => new Date(a.unlock_at).getTime() - new Date(b.unlock_at).getTime())[0] ?? null,
    [capsules, nowMs],
  )

  const myTurnGameCount = useMemo(() => {
    if (!user) return 0
    return (gameSessionsQuery.data ?? []).filter(
      (s) =>
        s.status === 'active' &&
        LITTLE_GAME_MAP.has(s.game_type as LittleGameId) &&
        isMyActionNeeded(s, user.id),
    ).length
  }, [gameSessionsQuery.data, user])

  const openKnowMeCount = useMemo(() => {
    if (!user) return 0
    return (knowMeRoundsQuery.data ?? []).filter((r) => {
      const revealed = Boolean(
        r.revealed_at ||
          (r.user1_answer && r.user1_answer.trim() && r.user2_answer && r.user2_answer.trim()),
      )
      if (revealed) return false
      const mine = r.asked_by_user_id === user.id ? r.user1_answer : r.user2_answer
      return !mine || !mine.trim()
    }).length
  }, [knowMeRoundsQuery.data, user])

  const unwatchedMatchesCount = useMemo(
    () => (watchMatchesQuery.data ?? []).filter((m) => !m.watched).length,
    [watchMatchesQuery.data],
  )

  async function sendPing() {
    if (!user || !coupleId) return
    setSending(true)
    try {
      const { error } = await getSupabaseClient().from('pings').insert({
        couple_id: coupleId,
        sender_id: user.id,
        type: 'thinking_of_you',
      })
      if (error) throw error
      const senderName = profile?.display_name.split(' ')[0] || 'Your person'
      notifyPartnerPush({
        title: `${senderName} is thinking of you ♡`,
        body: 'Tap to open your shared space and send a little love back.',
        url: '/app/home',
        tag: 'us-ping',
      })
      showToast(`A little love is on its way to ${partner?.display_name || 'your person'}.`)
    } catch (pingError) {
      showToast(pingError instanceof Error ? pingError.message : 'Your ping could not be sent.', 'error')
    } finally {
      setSending(false)
    }
  }

  async function enablePushFromHome() {
    if (!user) return
    setEnablingPush(true)
    try {
      await subscribeToPush(user.id)
      setShowPushPrompt(false)
      showToast('Push notifications enabled on this device ♡')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not enable push notifications.', 'error')
    } finally {
      setEnablingPush(false)
    }
  }

  function dismissPushPrompt() {
    window.localStorage.setItem('us_push_prompt_dismissed', '1')
    setShowPushPrompt(false)
  }

  return (
    <div className="relative space-y-4">
      {heartId > 0 && (
        <motion.div
          key={heartId}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.7, 1.15, 1, 0.9], y: [24, -12, -42, -80] }}
          aria-label="Your partner sent you a thinking-of-you ping"
          className="pointer-events-none fixed inset-x-0 top-[38%] z-40 mx-auto grid w-fit place-items-center text-rose drop-shadow-lg"
          initial={{ opacity: 0 }}
          role="status"
          transition={{ duration: 2.4, ease: 'easeOut' }}
        >
          <Heart className="h-20 w-20 fill-current" />
          <span className="mt-2 rounded-full bg-card px-4 py-2 text-sm font-semibold text-ink shadow-cozy">Thinking of you ♡</span>
        </motion.div>
      )}

      {/* Thinking of You Hero */}
      <Card className="overflow-hidden border-0 bg-gradient-to-br from-rose/20 via-card to-sage/15">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Sparkles className="h-4 w-4" /> Today’s little moment</p>
            <h2 className="mt-3 font-display text-2xl font-semibold leading-tight text-ink dark:text-warm-100">Distance can’t stop a little love.</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Send a small reminder that your person is on your mind.</p>
          </div>
          <Heart className="mt-1 h-7 w-7 shrink-0 fill-rose/50 text-terracotta" />
        </div>
        <Button busy={sending} className="mt-5 w-full sm:w-auto" onClick={() => void sendPing()} type="button">
          <Heart className="h-4 w-4 fill-current" /> Thinking of You
        </Button>
      </Card>

      {/* Gentle Push Notification Prompt */}
      {showPushPrompt && (
        <Card className="relative flex flex-col gap-3 border-accent/20 bg-card sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3 pr-8 sm:items-center sm:pr-0">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent">
              <BellRing className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink dark:text-warm-100">Never miss a little moment</p>
              <p className="text-xs leading-5 text-muted">Turn on push notifications for pings, Polaroids, dates & capsules.</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button busy={enablingPush} className="min-h-10 w-full px-4 py-2 text-xs sm:w-auto" onClick={() => void enablePushFromHome()} type="button">
              Enable notifications
            </Button>
            <button
              aria-label="Dismiss notification prompt"
              className="absolute right-3 top-3 rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 sm:static"
              onClick={dismissPushPrompt}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </Card>
      )}

      {/* Unlocked Time Capsule Banner */}
      {readyCapsules.length > 0 && (
        <Link className="block" to="/app/memories?tab=vault">
          <Card className="border-terracotta/25 bg-gradient-to-br from-rose/20 via-card to-terracotta/15 transition hover:border-terracotta/45">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-terracotta text-white shadow-sm">
                  <MailOpen className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">Ready to unseal</p>
                  <p className="mt-0.5 font-display text-base font-semibold text-ink dark:text-warm-100">
                    {readyCapsules.length === 1
                      ? `“${readyCapsules[0].title}” is unlocked ♡`
                      : `${readyCapsules.length} time capsules are ready to open ♡`}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-terracotta" />
            </div>
          </Card>
        </Link>
      )}

      {/* Partner Time & Cities */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100"><Clock3 className="h-4 w-4 shrink-0 text-sage" /> Your person’s time</div>
          <p className="mt-3 font-display text-2xl font-semibold text-ink dark:text-warm-100">
            {partner ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: partner.timezone }).format(new Date(nowMs)) : '—'}
          </p>
          <p className="mt-1 break-words text-sm text-muted">{partner?.timezone ?? 'Connect with your partner to see their local time.'}</p>
        </Card>
        <Card className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100"><MapPin className="h-4 w-4 shrink-0 text-terracotta" /> A little closer</div>
          <p className="mt-3 break-words font-display text-2xl font-semibold text-ink dark:text-warm-100">{profile?.city || 'Two places, one space'}</p>
          <p className="mt-1 break-words text-sm text-muted">{partner?.city ? `And ${partner.display_name} in ${partner.city}` : 'Add your city in Us → Settings.'}</p>
        </Card>
      </div>

      {/* Play Together Widget */}
      <Link className="block" to="/app/games">
        <Card className="transition hover:border-accent/25">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
              <Gamepad2 className="h-4 w-4 text-accent" /> Play together
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
              {myTurnGameCount + openKnowMeCount > 0
                ? `${myTurnGameCount + openKnowMeCount} waiting on you ♡`
                : 'Open hub'}{' '}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            {myTurnGameCount > 0
              ? `It’s your turn in ${myTurnGameCount} ${myTurnGameCount === 1 ? 'little game' : 'little games'}`
              : openKnowMeCount > 0
                ? `${openKnowMeCount} Know-Me ${openKnowMeCount === 1 ? 'card is' : 'cards are'} waiting for your answer`
                : unwatchedMatchesCount > 0
                  ? `${unwatchedMatchesCount} shared Watch-Party ${unwatchedMatchesCount === 1 ? 'match' : 'matches'} ready for movie night`
                  : '22 turn-based games, Know-Me cards, Watch-Party Matcher, and A Little Roulette.'}
          </p>
        </Card>
      </Link>

      {/* 1. Countdowns & Milestones Widget */}
      <Link className="block" to="/app/memories?tab=countdowns">
        <Card className="transition hover:border-accent/25">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
              <CalendarHeart className="h-4 w-4 text-terracotta" /> Countdowns & milestones
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>

          {reunionParts && !reunionParts.isPast ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-4 gap-1.5 text-center sm:gap-2">
                {[
                  { value: reunionParts.days, label: 'Days' },
                  { value: reunionParts.hours, label: 'Hours' },
                  { value: reunionParts.minutes, label: 'Mins' },
                  { value: reunionParts.seconds, label: 'Secs' },
                ].map((unit) => (
                  <div
                    className="min-w-0 rounded-2xl bg-rose/10 px-1 py-2.5 dark:bg-white/5 sm:px-2"
                    key={unit.label}
                  >
                    <p className="truncate font-display text-lg font-semibold tabular-nums text-ink dark:text-warm-100 sm:text-xl">
                      {String(unit.value).padStart(2, '0')}
                    </p>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted">{unit.label}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted">
                Until your next hello
                {anniversarySummary ? ` • ${anniversarySummary.totalDays.toLocaleString()} days together` : ''}
              </p>
            </div>
          ) : anniversarySummary || nextMilestone ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                  {nextMilestone
                    ? nextMilestone.title
                    : `${anniversarySummary!.totalDays.toLocaleString()} days together`}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {nextMilestone
                    ? `${formatRelativeDaysLabel(nextMilestone.target_date, nextMilestone.is_recurring).label} • ${formatCalendarDate(nextMilestone.target_date)}`
                    : `${anniversarySummary!.summary} • Since ${formatCalendarDate(couple?.anniversary_date)}`}
                </p>
              </div>
              {nextMilestone && anniversarySummary && (
                <span className="rounded-full bg-sage/15 px-3 py-1 text-xs font-semibold text-sage">
                  {anniversarySummary.totalDays.toLocaleString()} days together
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2.5 text-sm leading-6 text-muted">
              Set your next hello, anniversary, or favorite upcoming dates to watch them count down together.
            </p>
          )}
        </Card>
      </Link>

      {/* 2. Polaroid Wall Preview */}
      <Link className="block" to="/app/memories?tab=polaroids">
        <Card className="transition hover:border-accent/25">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
              <Camera className="h-4 w-4 text-accent" /> Your Polaroid wall
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
              {polaroidsQuery.data?.length ? `${polaroidsQuery.data.length} pinned` : 'Add photo'}{' '}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>

          {recentPolaroids.length > 0 ? (
            <div className="mt-4 grid grid-cols-3 gap-2 overflow-hidden px-0.5 py-1 sm:gap-3">
              {recentPolaroids.map((item) => (
                <div
                  className="min-w-0 rounded-xl bg-[#fffef9] p-1.5 pb-2 shadow-sm ring-1 ring-black/5 dark:bg-[#433a45] dark:ring-white/10 sm:pb-2.5"
                  key={item.id}
                  style={{ transform: `rotate(${item.tilt * 0.5}deg)` }}
                >
                  <div className="aspect-square overflow-hidden rounded-lg bg-stone-200/70 dark:bg-black/25">
                    {item.signedUrl ? (
                      <img
                        alt={item.caption || 'Shared Polaroid'}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        src={item.signedUrl}
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-muted">
                        <Camera className="h-5 w-5 opacity-40" />
                      </div>
                    )}
                  </div>
                  <p className="mt-1.5 truncate px-0.5 font-display text-[11px] text-ink dark:text-warm-100">
                    {item.caption || 'Little moment'}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2.5 text-sm leading-6 text-muted">
              Pin snapshots from near and far — your latest Polaroids will appear right here.
            </p>
          )}
        </Card>
      </Link>

      {/* 3 & 4. Map + Inside Jokes & Time Capsules */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link className="block min-w-0" to="/app/memories?tab=map">
          <Card className="flex h-full min-w-0 flex-col justify-between gap-3 transition hover:border-accent/25">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
                <MapPinned className="h-4 w-4 shrink-0 text-sage" /> <span className="truncate">Places on your map</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent" />
            </div>
            <WorldMap compact places={places} preview />
            <p className="truncate text-xs text-muted">
              {places.length > 0
                ? `${places.length} ${places.length === 1 ? 'place' : 'places'} pinned • Latest: ${places[0].name}`
                : 'Pin your cities, trips, and dream destinations.'}
            </p>
          </Card>
        </Link>

        <Link className="block min-w-0" to="/app/memories?tab=vault">
          <Card className="flex h-full min-w-0 flex-col justify-between gap-3 transition hover:border-accent/25">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
                <MessageCircleHeart className="h-4 w-4 shrink-0 text-terracotta" /> <span className="truncate">Jokes & capsules</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent" />
            </div>

            {dailyJoke ? (
              <div className="min-w-0 rounded-2xl bg-black/[0.03] p-3.5 dark:bg-white/5">
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-sage">
                  {dailyJoke.context_tag || 'Inside joke'}
                </p>
                <p className="mt-1 line-clamp-2 break-words font-display text-base leading-snug text-ink dark:text-warm-100">
                  “{dailyJoke.phrase}”
                </p>
              </div>
            ) : (
              <p className="text-sm leading-6 text-muted">
                Keep the phrases only you two understand and seal letters for your future selves.
              </p>
            )}

            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              {nextSealedCapsule ? (
                <span className="inline-flex items-center gap-1.5 text-sage">
                  <Hourglass className="h-3.5 w-3.5" />
                  Next capsule in {Math.max(1, getCountdownParts(nextSealedCapsule.unlock_at, nowMs).days)}d
                </span>
              ) : (
                <span>
                  {jokes.length} {jokes.length === 1 ? 'joke' : 'jokes'} • {capsules.length}{' '}
                  {capsules.length === 1 ? 'capsule' : 'capsules'}
                </span>
              )}
              <span className="font-semibold text-accent">Open vault</span>
            </div>
          </Card>
        </Link>
      </div>
    </div>
  )
}
