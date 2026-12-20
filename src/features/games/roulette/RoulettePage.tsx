import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Dices,
  ExternalLink,
  Globe,
  Heart,
  Plus,
  RotateCw,
  SkipForward,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../components/ui/Toast'
import { useAuth } from '../../../hooks/useAuth'
import { useCouple } from '../../../hooks/useCouple'
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  type CalendarEventItem,
} from '../../../lib/calendar'
import type { RouletteCustomPick, RouletteHistoryRow, RouletteStatus } from '../../../lib/database.types'
import { notifyPartnerPush } from '../../../lib/push'
import { getSupabaseClient } from '../../../lib/supabase'
import type {
  RouletteActivity,
  RouletteCategory,
  RouletteCost,
  RouletteDuration,
} from '../../../types'
import { formatCalendarDate } from '../../memories/utils'
import {
  triggerGentleHaptic,
  useGamesRealtime,
  useRouletteCustomPicks,
  useRouletteHistory,
} from '../useGames'
import { ROULETTE_ACTIVITIES, ROULETTE_CATEGORIES } from './data'

interface ExtendedRouletteActivity extends RouletteActivity {
  isCustom?: boolean
  customRowId?: string
}

const DURATION_LABELS: Record<RouletteDuration, string> = {
  quick: 'Quick (<30m)',
  medium: '1–2 hrs',
  long: 'Half-day+',
}

const COST_LABELS: Record<RouletteCost, string> = {
  free: 'Free',
  low: 'Low-key ($)',
  splurge: 'Treat ($$)',
}

const WHEEL_COLORS = [
  '#bd705d', // terracotta
  '#6f9275', // sage
  '#c98686', // dusty rose
  '#7e6585', // plum
  '#c78d52', // honey amber
  '#567a72', // pine teal
  '#a6636b', // berry
  '#7d6b5d', // warm cocoa
]

function parseCustomPick(row: RouletteCustomPick): ExtendedRouletteActivity {
  let duration: RouletteDuration = 'medium'
  let cost: RouletteCost = 'free'
  let remoteFriendly = true

  for (const tag of row.tags ?? []) {
    if (tag === 'duration:quick') duration = 'quick'
    else if (tag === 'duration:medium') duration = 'medium'
    else if (tag === 'duration:long') duration = 'long'
    else if (tag === 'cost:free') cost = 'free'
    else if (tag === 'cost:low') cost = 'low'
    else if (tag === 'cost:splurge') cost = 'splurge'
    else if (tag === 'remote:true') remoteFriendly = true
    else if (tag === 'remote:false') remoteFriendly = false
  }

  const validCategory = ROULETTE_CATEGORIES.includes(row.category as RouletteCategory)
    ? (row.category as RouletteCategory)
    : 'Spontaneous & Silly'

  return {
    id: `custom-${row.id}`,
    customRowId: row.id,
    isCustom: true,
    text: row.text,
    category: validCategory,
    duration,
    cost,
    remoteFriendly,
  }
}

function getDefaultDateTimeLocal(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(19, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function RoulettePage() {
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const historyQuery = useRouletteHistory(coupleId)
  const customPicksQuery = useRouletteCustomPicks(coupleId)
  useGamesRealtime(coupleId)

  const [tab, setTab] = useState<'spin' | 'history' | 'custom'>('spin')

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Custom' | RouletteCategory>('All')
  const [remoteOnly, setRemoteOnly] = useState(false)
  const [budgetFilter, setBudgetFilter] = useState<'Any' | RouletteCost>('Any')
  const [durationFilter, setDurationFilter] = useState<'Any' | RouletteDuration>('Any')

  // Wheel & slot reel state
  const [wheelAngle, setWheelAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [tickerText, setTickerText] = useState<string | null>(null)
  const [currentPick, setCurrentPick] = useState<ExtendedRouletteActivity | null>(null)
  const [savingPick, setSavingPick] = useState(false)
  const [savedPickId, setSavedPickId] = useState<string | null>(null)
  const timersRef = useRef<number[]>([])

  // Custom pick form state
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [customText, setCustomText] = useState('')
  const [customCategory, setCustomCategory] = useState<RouletteCategory>('Cozy at Home')
  const [customDuration, setCustomDuration] = useState<RouletteDuration>('medium')
  const [customCost, setCustomCost] = useState<RouletteCost>('free')
  const [customRemote, setCustomRemote] = useState(true)
  const [addingCustom, setAddingCustom] = useState(false)

  // Calendar export modal state
  const [calendarTarget, setCalendarTarget] = useState<{
    uid: string
    title: string
    category: string
  } | null>(null)
  const [scheduleInput, setScheduleInput] = useState(getDefaultDateTimeLocal)

  // History status updating
  const [updatingHistoryId, setUpdatingHistoryId] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id)
      }
      timersRef.current = []
    }
  }, [])

  const myName = profile?.display_name.split(' ')[0] || 'Your partner'
  const partnerName = partner?.display_name.split(' ')[0] || 'your partner'

  const customPicksRows = customPicksQuery.data ?? []
  const historyRows = historyQuery.data ?? []

  const customActivities = useMemo(
    () => customPicksRows.map(parseCustomPick),
    [customPicksRows],
  )

  const allActivities = useMemo<ExtendedRouletteActivity[]>(
    () => [...customActivities, ...ROULETTE_ACTIVITIES],
    [customActivities],
  )

  const filteredPool = useMemo(() => {
    return allActivities.filter((item) => {
      if (categoryFilter === 'Custom' && !item.isCustom) return false
      if (
        categoryFilter !== 'All' &&
        categoryFilter !== 'Custom' &&
        item.category !== categoryFilter
      ) {
        return false
      }
      if (remoteOnly && !item.remoteFriendly) return false
      if (budgetFilter !== 'Any' && item.cost !== budgetFilter) return false
      if (durationFilter !== 'Any' && item.duration !== durationFilter) return false
      return true
    })
  }, [allActivities, categoryFilter, remoteOnly, budgetFilter, durationFilter])

  const pendingHistoryCount = useMemo(
    () => historyRows.filter((r) => r.status === 'pending').length,
    [historyRows],
  )

  function clearSpinTimers() {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current = []
  }

  function spinWheel() {
    if (spinning) return
    if (filteredPool.length === 0) {
      showToast('No activities match those exact filters — try loosening one!', 'error')
      return
    }

    clearSpinTimers()
    setSpinning(true)
    setSavedPickId(null)

    const candidates =
      filteredPool.length > 1 && currentPick
        ? filteredPool.filter((a) => a.id !== currentPick.id)
        : filteredPool
    const winner = candidates[Math.floor(Math.random() * candidates.length)]

    // Rotate wheel 5 to 7 full revolutions + random stop angle
    const extraSpins = (5 + Math.floor(Math.random() * 3)) * 360
    const randomOffset = Math.floor(Math.random() * 360)
    setWheelAngle((prev) => prev + extraSpins + randomOffset)
    triggerGentleHaptic(15)

    // Decelerating slot-reel ticker steps (~2.15 seconds total)
    const stepDelays = [
      60, 125, 195, 270, 350, 440, 540, 650, 775, 915, 1070, 1245, 1445, 1675, 1930,
    ]
    for (const delay of stepDelays) {
      const tid = window.setTimeout(() => {
        const sample = filteredPool[Math.floor(Math.random() * filteredPool.length)]
        setTickerText(sample.text)
        triggerGentleHaptic(7)
      }, delay)
      timersRef.current.push(tid)
    }

    const finalTid = window.setTimeout(() => {
      setTickerText(null)
      setCurrentPick(winner)
      setSpinning(false)
      triggerGentleHaptic([18, 35, 22])
    }, 2200)
    timersRef.current.push(finalTid)
  }

  async function acceptAndSavePick() {
    if (!coupleId || !user || !currentPick || savingPick) return
    setSavingPick(true)
    try {
      const { error } = await getSupabaseClient().from('roulette_history').insert({
        couple_id: coupleId,
        activity_id: currentPick.id,
        activity_text: currentPick.text,
        category: currentPick.category,
        spun_by_user_id: user.id,
        status: 'pending',
      })
      if (error) throw error

      setSavedPickId(currentPick.id)
      triggerGentleHaptic([14, 30, 14])
      notifyPartnerPush({
        title: '🎲 Fate picked our next plan!',
        body: `${myName} spun: "${currentPick.text}"`,
        url: '/app/games/roulette',
        tag: 'roulette-pick',
      })
      void queryClient.invalidateQueries({ queryKey: ['roulette_history', coupleId] })
      showToast(`Saved & shared with ${partnerName}!`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save activity.', 'error')
    } finally {
      setSavingPick(false)
    }
  }

  function openCalendarModal(uid: string, title: string, category: string) {
    setScheduleInput(getDefaultDateTimeLocal())
    setCalendarTarget({ uid, title, category })
  }

  const builtCalendarEvent = useMemo<CalendarEventItem | null>(() => {
    if (!calendarTarget) return null
    const parsed = new Date(scheduleInput)
    const validStart = Number.isNaN(parsed.getTime()) ? new Date() : parsed
    return {
      uid: calendarTarget.uid,
      title: `Us Roulette: ${calendarTarget.title.slice(0, 90)}`,
      startIso: validStart.toISOString(),
      isAllDay: false,
      description: `${calendarTarget.title}\n\nCategory: ${calendarTarget.category} • Picked in Us (A Little Roulette)`,
      reminderMinutesBefore: 60,
    }
  }, [calendarTarget, scheduleInput])

  function handleAppleCalendarDownload() {
    if (!builtCalendarEvent) return
    downloadIcsFile([builtCalendarEvent], 'us-roulette-date.ics')
    showToast('Downloaded .ics file for Apple Calendar.')
    setCalendarTarget(null)
  }

  async function updateHistoryStatus(row: RouletteHistoryRow, status: RouletteStatus) {
    if (!coupleId) return
    setUpdatingHistoryId(row.id)
    try {
      const { error } = await getSupabaseClient()
        .from('roulette_history')
        .update({ status })
        .eq('id', row.id)
        .eq('couple_id', coupleId)
      if (error) throw error
      void queryClient.invalidateQueries({ queryKey: ['roulette_history', coupleId] })
      showToast(
        status === 'done'
          ? 'Marked as done together ♡'
          : status === 'skipped'
            ? 'Marked as skipped'
            : 'Moved back to up-next',
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update status.', 'error')
    } finally {
      setUpdatingHistoryId(null)
    }
  }

  async function deleteHistoryRow(rowId: string) {
    if (!coupleId) return
    setUpdatingHistoryId(rowId)
    try {
      const { error } = await getSupabaseClient()
        .from('roulette_history')
        .delete()
        .eq('id', rowId)
        .eq('couple_id', coupleId)
      if (error) throw error
      void queryClient.invalidateQueries({ queryKey: ['roulette_history', coupleId] })
      showToast('Removed from history.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete entry.', 'error')
    } finally {
      setUpdatingHistoryId(null)
    }
  }

  async function handleAddCustomPick(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!coupleId || !user || !customText.trim() || addingCustom) return
    setAddingCustom(true)
    try {
      const tags = [
        `duration:${customDuration}`,
        `cost:${customCost}`,
        `remote:${customRemote ? 'true' : 'false'}`,
      ]
      const { error } = await getSupabaseClient().from('roulette_custom_picks').insert({
        couple_id: coupleId,
        text: customText.trim(),
        category: customCategory,
        tags,
        created_by: user.id,
      })
      if (error) throw error

      setCustomText('')
      setCustomModalOpen(false)
      triggerGentleHaptic(14)
      void queryClient.invalidateQueries({ queryKey: ['roulette_custom_picks', coupleId] })
      showToast('Added to your roulette pool!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add custom pick.', 'error')
    } finally {
      setAddingCustom(false)
    }
  }

  async function deleteCustomPick(rowId: string) {
    if (!coupleId) return
    try {
      const { error } = await getSupabaseClient()
        .from('roulette_custom_picks')
        .delete()
        .eq('id', rowId)
        .eq('couple_id', coupleId)
      if (error) throw error
      void queryClient.invalidateQueries({ queryKey: ['roulette_custom_picks', coupleId] })
      showToast('Removed custom pick.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete custom pick.', 'error')
    }
  }

  const wheelGradient = useMemo(() => {
    const slice = 360 / WHEEL_COLORS.length
    const stops = WHEEL_COLORS.map(
      (color, idx) => `${color} ${idx * slice}deg ${(idx + 1) * slice}deg`,
    )
    return `conic-gradient(${stops.join(', ')})`
  }, [])

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-ink dark:hover:text-warm-100"
          to="/app/games"
        >
          <ArrowLeft className="h-4 w-4" /> Play together
        </Link>
        <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
          {allActivities.length.toLocaleString()} ideas in jar
        </span>
      </div>

      {/* Hero + Navigation Tabs */}
      <Card className="bg-gradient-to-br from-sage/15 via-card to-terracotta/12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">
              No more “what should we do?”
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ink dark:text-warm-100">
              A Little Roulette
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Filter by your time, budget, and distance — then let fate pick your next shared plan.
            </p>
          </div>
          <Button onClick={() => setCustomModalOpen(true)} type="button" variant="secondary">
            <Plus className="h-4 w-4 text-accent" />
            <span>Add idea</span>
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-black/[0.04] p-1 dark:bg-white/[0.06]">
          <button
            className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'spin'
                ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                : 'text-muted hover:text-ink dark:hover:text-warm-100'
            }`}
            onClick={() => setTab('spin')}
            type="button"
          >
            Wheel ({filteredPool.length.toLocaleString()})
          </button>
          <button
            className={`inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'history'
                ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                : 'text-muted hover:text-ink dark:hover:text-warm-100'
            }`}
            onClick={() => setTab('history')}
            type="button"
          >
            <span>Saved</span>
            {pendingHistoryCount > 0 ? (
              <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                {pendingHistoryCount}
              </span>
            ) : null}
          </button>
          <button
            className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'custom'
                ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                : 'text-muted hover:text-ink dark:hover:text-warm-100'
            }`}
            onClick={() => setTab('custom')}
            type="button"
          >
            Ours ({customActivities.length})
          </button>
        </div>
      </Card>

      {tab === 'spin' ? (
        <div className="space-y-4">
          {/* Filter Pills */}
          <Card className="space-y-3 p-4">
            {/* Category row */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Vibe & Category
                </span>
                <button
                  aria-pressed={remoteOnly}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    remoteOnly
                      ? 'bg-sage text-white shadow-sm'
                      : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                  }`}
                  onClick={() => setRemoteOnly((v) => !v)}
                  type="button"
                >
                  <Globe className="h-3 w-3" />
                  <span>Remote-friendly</span>
                </button>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    categoryFilter === 'All'
                      ? 'bg-accent text-white'
                      : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                  }`}
                  onClick={() => setCategoryFilter('All')}
                  type="button"
                >
                  All ({allActivities.length.toLocaleString()})
                </button>
                {customActivities.length > 0 ? (
                  <button
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      categoryFilter === 'Custom'
                        ? 'bg-accent text-white'
                        : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                    }`}
                    onClick={() => setCategoryFilter('Custom')}
                    type="button"
                  >
                    Our Custom ({customActivities.length})
                  </button>
                ) : null}
                {ROULETTE_CATEGORIES.map((cat) => (
                  <button
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      categoryFilter === cat
                        ? 'bg-accent text-white'
                        : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                    }`}
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    type="button"
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget & Time */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <Wallet className="h-3 w-3" /> Budget
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['Any', 'free', 'low', 'splurge'] as const).map((cost) => (
                    <button
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        budgetFilter === cost
                          ? 'bg-ink text-white dark:bg-warm-100 dark:text-stone-900'
                          : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                      }`}
                      key={cost}
                      onClick={() => setBudgetFilter(cost)}
                      type="button"
                    >
                      {cost === 'Any' ? 'Any' : COST_LABELS[cost]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <Clock className="h-3 w-3" /> Time available
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['Any', 'quick', 'medium', 'long'] as const).map((dur) => (
                    <button
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        durationFilter === dur
                          ? 'bg-ink text-white dark:bg-warm-100 dark:text-stone-900'
                          : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                      }`}
                      key={dur}
                      onClick={() => setDurationFilter(dur)}
                      type="button"
                    >
                      {dur === 'Any' ? 'Any' : DURATION_LABELS[dur]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Animated Roulette Wheel + Slot Ticker */}
          <Card className="space-y-5 p-5 text-center">
            <div className="relative mx-auto h-52 w-52 sm:h-60 sm:w-60">
              {/* Top Pointer Notch */}
              <div
                aria-hidden="true"
                className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-md"
              >
                <div className="h-0 w-0 border-l-[11px] border-r-[11px] border-t-[18px] border-l-transparent border-r-transparent border-t-ink dark:border-t-warm-100" />
              </div>

              {/* Outer Rim + Rotating Conic Wheel */}
              <div className="h-full w-full rounded-full border-[6px] border-stone-800/85 p-1.5 shadow-xl dark:border-warm-100/20">
                <div
                  className="relative h-full w-full rounded-full shadow-inner"
                  style={{
                    background: wheelGradient,
                    transform: `rotate(${wheelAngle}deg)`,
                    transition: spinning
                      ? 'transform 2.2s cubic-bezier(0.16, 1, 0.3, 1)'
                      : 'none',
                  }}
                >
                  {/* Decorative rim pegs */}
                  {WHEEL_COLORS.map((_, idx) => (
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 h-full w-0.5 -translate-x-1/2 -translate-y-1/2"
                      key={idx}
                      style={{ transform: `translate(-50%, -50%) rotate(${idx * 45}deg)` }}
                    >
                      <span className="block h-2 w-2 -translate-x-[3px] translate-y-1.5 rounded-full bg-white/85 shadow-sm" />
                    </span>
                  ))}
                </div>
              </div>

              {/* Center Spin Medallion Button */}
              <button
                aria-label="Spin the roulette wheel"
                className="absolute left-1/2 top-1/2 z-10 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white/90 bg-card text-ink shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-60 dark:border-stone-800 dark:text-warm-100"
                disabled={spinning || filteredPool.length === 0}
                onClick={spinWheel}
                type="button"
              >
                <div className="flex flex-col items-center">
                  <Dices className={`h-5 w-5 text-accent ${spinning ? 'animate-spin' : ''}`} />
                  <span className="mt-0.5 font-display text-xs font-bold uppercase tracking-wider">
                    {spinning ? 'Spin…' : 'Spin'}
                  </span>
                </div>
              </button>
            </div>

            {/* Slot-Reel Ticker Window / Result Display */}
            <div className="mx-auto max-w-lg">
              {spinning ? (
                <div className="rounded-2xl border border-accent/25 bg-black/[0.03] px-4 py-5 dark:bg-white/[0.04]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                    Shuffling {filteredPool.length.toLocaleString()} possibilities…
                  </p>
                  <p className="mt-2 line-clamp-2 min-h-[3rem] font-display text-base font-medium text-ink/85 dark:text-warm-100/85">
                    {tickerText ?? 'Giving the wheel a good spin…'}
                  </p>
                </div>
              ) : currentPick ? (
                <motion.div
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="space-y-4 rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 via-card to-sage/10 p-4 text-left sm:p-5"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  key={currentPick.id}
                  transition={{ duration: 0.25 }}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {currentPick.category}
                    </span>
                    <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink dark:bg-white/10 dark:text-warm-100">
                      {DURATION_LABELS[currentPick.duration]}
                    </span>
                    <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink dark:bg-white/10 dark:text-warm-100">
                      {COST_LABELS[currentPick.cost]}
                    </span>
                    {currentPick.remoteFriendly ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sage/15 px-2.5 py-0.5 text-[11px] font-semibold text-sage">
                        <Globe className="h-3 w-3" /> Remote OK
                      </span>
                    ) : null}
                    {currentPick.isCustom ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose/20 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                        <Heart className="h-3 w-3" /> Our custom pick
                      </span>
                    ) : null}
                  </div>

                  <p className="font-display text-lg font-semibold leading-7 text-ink dark:text-warm-100 sm:text-xl">
                    {currentPick.text}
                  </p>

                  <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                    <Button
                      busy={savingPick}
                      className="flex-1"
                      disabled={savedPickId === currentPick.id}
                      onClick={() => void acceptAndSavePick()}
                      type="button"
                    >
                      {savedPickId === currentPick.id ? (
                        <>
                          <Check className="h-4 w-4" /> Saved for you two
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" /> Accept & Save
                        </>
                      )}
                    </Button>

                    <Button
                      className="flex-1"
                      onClick={() =>
                        openCalendarModal(
                          `roulette-${currentPick.id}-${Date.now()}`,
                          currentPick.text,
                          currentPick.category,
                        )
                      }
                      type="button"
                      variant="secondary"
                    >
                      <Calendar className="h-4 w-4 text-accent" /> Add to Calendar
                    </Button>

                    <Button onClick={spinWheel} type="button" variant="secondary">
                      <RotateCw className="h-4 w-4" /> Spin Again
                    </Button>
                  </div>
                </motion.div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted">
                    Tap the wheel or button below to draw from{' '}
                    <strong className="text-ink dark:text-warm-100">
                      {filteredPool.length.toLocaleString()}
                    </strong>{' '}
                    matching activities.
                  </p>
                  <Button
                    disabled={filteredPool.length === 0}
                    onClick={spinWheel}
                    type="button"
                  >
                    <Dices className="h-4 w-4" /> Spin the Wheel
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      ) : tab === 'history' ? (
        /* SAVED ROULETTE HISTORY */
        <div className="space-y-3">
          {historyRows.length === 0 ? (
            <Card className="space-y-3 py-10 text-center">
              <p className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                No accepted spins yet
              </p>
              <p className="mx-auto max-w-sm text-sm text-muted">
                Spin the wheel and tap “Accept & Save” to share your next spontaneous date idea with{' '}
                {partnerName}.
              </p>
              <div className="pt-1">
                <Button onClick={() => setTab('spin')} type="button">
                  Spin the wheel
                </Button>
              </div>
            </Card>
          ) : (
            historyRows.map((row) => {
              const spunByMe = row.spun_by_user_id === user?.id
              return (
                <Card className="space-y-3 p-4" key={row.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-accent/12 px-2.5 py-0.5 text-xs font-semibold text-accent">
                        {row.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.status === 'done'
                            ? 'bg-sage/15 text-sage'
                            : row.status === 'skipped'
                              ? 'bg-black/[0.05] text-muted dark:bg-white/10'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {row.status === 'done'
                          ? 'Done ✓'
                          : row.status === 'skipped'
                            ? 'Skipped'
                            : 'Up next ♡'}
                      </span>
                    </div>
                    <span className="text-xs text-muted">
                      Spun by {spunByMe ? 'you' : partnerName} •{' '}
                      {formatCalendarDate(row.created_at)}
                    </span>
                  </div>

                  <p
                    className={`font-display text-base font-semibold leading-6 ${
                      row.status === 'skipped'
                        ? 'text-muted line-through'
                        : 'text-ink dark:text-warm-100'
                    }`}
                  >
                    {row.activity_text}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2.5 dark:border-white/10">
                    <div className="flex flex-wrap gap-1.5">
                      {row.status !== 'done' ? (
                        <button
                          className="inline-flex items-center gap-1 rounded-xl bg-sage/15 px-3 py-1.5 text-xs font-semibold text-sage transition hover:bg-sage/25"
                          disabled={updatingHistoryId === row.id}
                          onClick={() => void updateHistoryStatus(row, 'done')}
                          type="button"
                        >
                          <Check className="h-3.5 w-3.5" /> We did this!
                        </button>
                      ) : (
                        <button
                          className="inline-flex items-center gap-1 rounded-xl bg-black/[0.04] px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ink dark:bg-white/10 dark:hover:text-warm-100"
                          disabled={updatingHistoryId === row.id}
                          onClick={() => void updateHistoryStatus(row, 'pending')}
                          type="button"
                        >
                          Do again
                        </button>
                      )}

                      {row.status === 'pending' ? (
                        <button
                          className="inline-flex items-center gap-1 rounded-xl bg-black/[0.04] px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ink dark:bg-white/10 dark:hover:text-warm-100"
                          disabled={updatingHistoryId === row.id}
                          onClick={() => void updateHistoryStatus(row, 'skipped')}
                          type="button"
                        >
                          <SkipForward className="h-3.5 w-3.5" /> Skip
                        </button>
                      ) : null}

                      <button
                        className="inline-flex items-center gap-1 rounded-xl bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accent/20"
                        onClick={() =>
                          openCalendarModal(`roulette-saved-${row.id}`, row.activity_text, row.category)
                        }
                        type="button"
                      >
                        <Calendar className="h-3.5 w-3.5" /> Calendar
                      </button>
                    </div>

                    <button
                      aria-label="Delete saved spin"
                      className="rounded-xl p-1.5 text-muted transition hover:bg-black/5 hover:text-rose-500 dark:hover:bg-white/10"
                      disabled={updatingHistoryId === row.id}
                      onClick={() => void deleteHistoryRow(row.id)}
                      type="button"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              )
            })
          )}
        </div>
      ) : (
        /* CUSTOM PICKS MANAGER */
        <div className="space-y-3">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                Your Inside-Joke Jar
              </h3>
              <p className="text-xs leading-5 text-muted">
                Add favorite neighborhood spots, silly traditions, or custom date nights right into
                your shared wheel.
              </p>
            </div>
            <Button onClick={() => setCustomModalOpen(true)} type="button">
              <Plus className="h-4 w-4" /> Add Custom Pick
            </Button>
          </Card>

          {customActivities.length === 0 ? (
            <Card className="space-y-2 py-10 text-center">
              <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                No custom picks yet
              </p>
              <p className="mx-auto max-w-sm text-sm text-muted">
                Drop in your favorite taco truck, late-night game, or secret lookout spot so fate
                can land on it.
              </p>
            </Card>
          ) : (
            customActivities.map((item) => (
              <Card className="flex items-start justify-between gap-3 p-4" key={item.id}>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                      {item.category}
                    </span>
                    <span className="rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] text-muted dark:bg-white/10">
                      {DURATION_LABELS[item.duration]}
                    </span>
                    <span className="rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] text-muted dark:bg-white/10">
                      {COST_LABELS[item.cost]}
                    </span>
                    {item.remoteFriendly ? (
                      <span className="rounded-full bg-sage/15 px-2 py-0.5 text-[11px] font-semibold text-sage">
                        Remote OK
                      </span>
                    ) : null}
                  </div>
                  <p className="break-words text-sm font-medium leading-6 text-ink dark:text-warm-100">
                    {item.text}
                  </p>
                </div>

                {item.customRowId ? (
                  <button
                    aria-label="Remove custom pick"
                    className="shrink-0 rounded-xl p-2 text-muted transition hover:bg-black/5 hover:text-rose-500 dark:hover:bg-white/10"
                    onClick={() => void deleteCustomPick(item.customRowId!)}
                    type="button"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Add Custom Pick Modal */}
      <Modal
        onClose={() => setCustomModalOpen(false)}
        open={customModalOpen}
        title="Add a custom roulette idea"
      >
        <form className="space-y-4" onSubmit={(e) => void handleAddCustomPick(e)}>
          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span>Activity or inside-joke idea</span>
            <textarea
              className="min-h-24 w-full rounded-2xl border border-stone-200 bg-white/85 px-4 py-3 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={280}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="e.g., Late-night pistachio gelato walk to the river bench…"
              required
              value={customText}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span>Category</span>
            <select
              className="w-full rounded-2xl border border-stone-200 bg-white/90 px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-stone-900 dark:text-warm-100"
              onChange={(e) => setCustomCategory(e.target.value as RouletteCategory)}
              value={customCategory}
            >
              {ROULETTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Time needed
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['quick', 'medium', 'long'] as const).map((d) => (
                  <button
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      customDuration === d
                        ? 'bg-accent text-white'
                        : 'bg-black/[0.04] text-muted dark:bg-white/10'
                    }`}
                    key={d}
                    onClick={() => setCustomDuration(d)}
                    type="button"
                  >
                    {DURATION_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Budget
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['free', 'low', 'splurge'] as const).map((c) => (
                  <button
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      customCost === c
                        ? 'bg-accent text-white'
                        : 'bg-black/[0.04] text-muted dark:bg-white/10'
                    }`}
                    key={c}
                    onClick={() => setCustomCost(c)}
                    type="button"
                  >
                    {COST_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-black/5 bg-black/[0.025] px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink dark:text-warm-100">
                Remote / long-distance friendly
              </p>
              <p className="text-xs text-muted">Can be done over video or phone call</p>
            </div>
            <input
              checked={customRemote}
              className="h-4 w-4 accent-[#bd705d]"
              onChange={(e) => setCustomRemote(e.target.checked)}
              type="checkbox"
            />
          </label>

          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={() => setCustomModalOpen(false)}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <Button busy={addingCustom} className="flex-1" type="submit">
              Save to Wheel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule & Add to Apple / Google Calendar Modal */}
      <Modal
        onClose={() => setCalendarTarget(null)}
        open={Boolean(calendarTarget && builtCalendarEvent)}
        title="Schedule & add to calendar"
      >
        {calendarTarget && builtCalendarEvent ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-black/[0.03] px-4 py-3 dark:bg-white/5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                {calendarTarget.category}
              </span>
              <p className="mt-1 font-display text-base font-semibold text-ink dark:text-warm-100">
                {calendarTarget.title}
              </p>
            </div>

            <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
              <span>When are you doing this?</span>
              <input
                className="w-full rounded-2xl border border-stone-200 bg-white/90 px-4 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                onChange={(e) => setScheduleInput(e.target.value)}
                type="datetime-local"
                value={scheduleInput}
              />
            </label>

            <div className="space-y-2.5">
              <Button className="w-full" onClick={handleAppleCalendarDownload} type="button">
                <Calendar className="h-4 w-4" /> Add to Apple Calendar (.ics)
              </Button>
              <a
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white/80 px-5 py-3 text-sm font-semibold text-ink ring-1 ring-black/8 transition hover:bg-white dark:bg-white/10 dark:text-warm-100 dark:ring-white/10 dark:hover:bg-white/15"
                href={buildGoogleCalendarUrl(builtCalendarEvent)}
                onClick={() => setCalendarTarget(null)}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ExternalLink className="h-4 w-4" /> Add to Google Calendar
              </a>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
