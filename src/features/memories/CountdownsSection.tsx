import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CalendarCheck2,
  CalendarHeart,
  CalendarPlus,
  Clock3,
  Heart,
  Pencil,
  Plane,
  Plus,
  Repeat,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import {
  makeAnniversaryEvent,
  makeMilestoneEvent,
  makeReunionEvent,
  type CalendarEventItem,
} from '../../lib/calendar'
import type { Couple, Milestone, MilestoneCategory, MilestoneKind, TimeCapsule } from '../../lib/database.types'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import { AddEventToCalendarModal, CalendarSyncModal } from './CalendarSyncModal'
import {
  daysBetweenDates,
  formatAuthor,
  formatCalendarDate,
  formatDateTime,
  formatDurationTogether,
  formatRelativeDaysLabel,
  getCountdownParts,
  getNextAnnualOccurrence,
  toDateInputValue,
  toDateTimeLocalValue,
} from './utils'

interface CountdownsSectionProps {
  couple: Couple
  userId: string
  partnerName?: string
  milestones: Milestone[]
  capsules: TimeCapsule[]
  isLoading: boolean
  error: Error | null
}

type MilestoneFilter = 'all' | 'upcoming' | 'milestones'

const categoryMeta: Record<MilestoneCategory, { label: string; icon: typeof Heart; tint: string }> = {
  reunion: { label: 'Reunion', icon: CalendarHeart, tint: 'bg-rose/20 text-terracotta' },
  anniversary: { label: 'Anniversary', icon: Heart, tint: 'bg-terracotta/15 text-terracotta' },
  trip: { label: 'Trip', icon: Plane, tint: 'bg-sage/20 text-sage' },
  first: { label: 'A first', icon: Sparkles, tint: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  moment: { label: 'Moment', icon: Star, tint: 'bg-accent/15 text-accent' },
}

export function CountdownsSection({
  couple,
  userId,
  partnerName,
  milestones,
  capsules,
  isLoading,
  error,
}: CountdownsSectionProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [filter, setFilter] = useState<MilestoneFilter>('all')

  // Next hello modal
  const [reunionOpen, setReunionOpen] = useState(false)
  const [reunionInput, setReunionInput] = useState('')
  const [savingReunion, setSavingReunion] = useState(false)

  // Anniversary modal
  const [anniversaryOpen, setAnniversaryOpen] = useState(false)
  const [anniversaryInput, setAnniversaryInput] = useState('')
  const [savingAnniversary, setSavingAnniversary] = useState(false)

  // Add/Edit milestone modal
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<MilestoneKind>('countdown')
  const [category, setCategory] = useState<MilestoneCategory>('moment')
  const [dateValue, setDateValue] = useState('')
  const [timeValue, setTimeValue] = useState('')
  const [isRecurring, setIsRecurring] = useState(false)
  const [note, setNote] = useState('')
  const [savingMilestone, setSavingMilestone] = useState(false)

  // Delete confirmation
  const [deletingMilestone, setDeletingMilestone] = useState<Milestone | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Calendar sync & single-event add modals
  const [syncOpen, setSyncOpen] = useState(false)
  const [calendarEvent, setCalendarEvent] = useState<CalendarEventItem | null>(null)

  useEffect(() => {
    if (!couple.next_reunion_at) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [couple.next_reunion_at])

  const reunionParts = useMemo(
    () => (couple.next_reunion_at ? getCountdownParts(couple.next_reunion_at, nowMs) : null),
    [couple.next_reunion_at, nowMs],
  )

  const anniversaryStats = useMemo(() => {
    if (!couple.anniversary_date) return null
    const duration = formatDurationTogether(couple.anniversary_date)
    const nextAnniversary = getNextAnnualOccurrence(couple.anniversary_date)
    const daysToNext = daysBetweenDates(new Date(), nextAnniversary)
    return { ...duration, nextAnniversary, daysToNext }
  }, [couple.anniversary_date])

  const filteredMilestones = useMemo(() => {
    const now = Date.now()
    const items = milestones.filter((item) => {
      if (filter === 'all') return true
      const isUpcoming = item.is_recurring || new Date(item.target_date).getTime() >= now || item.kind === 'countdown'
      return filter === 'upcoming' ? isUpcoming : !isUpcoming || item.kind === 'milestone'
    })
    return [...items].sort((a, b) => {
      const aTime = a.is_recurring ? getNextAnnualOccurrence(a.target_date).getTime() : new Date(a.target_date).getTime()
      const bTime = b.is_recurring ? getNextAnnualOccurrence(b.target_date).getTime() : new Date(b.target_date).getTime()
      const aFuture = aTime >= now
      const bFuture = bTime >= now
      if (aFuture && !bFuture) return -1
      if (!aFuture && bFuture) return 1
      return aFuture ? aTime - bTime : bTime - aTime
    })
  }, [milestones, filter])

  function openReunionModal() {
    setReunionInput(toDateTimeLocalValue(couple.next_reunion_at))
    setReunionOpen(true)
  }

  function openAnniversaryModal() {
    setAnniversaryInput(couple.anniversary_date ?? '')
    setAnniversaryOpen(true)
  }

  function openAddModal() {
    setEditingMilestone(null)
    setTitle('')
    setKind('countdown')
    setCategory('trip')
    setDateValue(toDateInputValue())
    setTimeValue('')
    setIsRecurring(false)
    setNote('')
    setEditorOpen(true)
  }

  function openEditModal(item: Milestone) {
    const dt = new Date(item.target_date)
    const pad = (n: number) => String(n).padStart(2, '0')
    setEditingMilestone(item)
    setTitle(item.title)
    setKind(item.kind)
    setCategory(item.category)
    setDateValue(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`)
    const hours = dt.getHours()
    const mins = dt.getMinutes()
    setTimeValue(hours === 0 && mins === 0 ? '' : `${pad(hours)}:${pad(mins)}`)
    setIsRecurring(item.is_recurring)
    setNote(item.note ?? '')
    setEditorOpen(true)
  }

  async function saveReunion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingReunion(true)
    try {
      const iso = reunionInput ? new Date(reunionInput).toISOString() : null
      const { error: updateError } = await getSupabaseClient()
        .from('couples')
        .update({ next_reunion_at: iso })
        .eq('id', couple.id)
      if (updateError) throw updateError
      await queryClient.invalidateQueries({ queryKey: ['couple'] })
      if (iso) {
        notifyPartnerPush({
          title: 'Your next hello is on the calendar ♡',
          body: `Counting down to ${formatDateTime(iso)}.`,
          url: '/app/memories?tab=countdowns',
          tag: 'us-reunion',
        })
      }
      showToast(iso ? 'Next hello saved.' : 'Next hello cleared.')
      setReunionOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update your next hello.', 'error')
    } finally {
      setSavingReunion(false)
    }
  }

  async function clearReunion() {
    setSavingReunion(true)
    try {
      const { error: updateError } = await getSupabaseClient()
        .from('couples')
        .update({ next_reunion_at: null })
        .eq('id', couple.id)
      if (updateError) throw updateError
      await queryClient.invalidateQueries({ queryKey: ['couple'] })
      showToast('Next hello cleared.')
      setReunionOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not clear next hello.', 'error')
    } finally {
      setSavingReunion(false)
    }
  }

  async function saveAnniversary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingAnniversary(true)
    try {
      const { error: updateError } = await getSupabaseClient()
        .from('couples')
        .update({ anniversary_date: anniversaryInput || null })
        .eq('id', couple.id)
      if (updateError) throw updateError
      await queryClient.invalidateQueries({ queryKey: ['couple'] })
      if (anniversaryInput) {
        notifyPartnerPush({
          title: 'Anniversary date saved ♡',
          body: `Set to ${formatCalendarDate(anniversaryInput)}.`,
          url: '/app/memories?tab=countdowns',
          tag: 'us-anniversary',
        })
      }
      showToast(anniversaryInput ? 'Anniversary date saved.' : 'Anniversary cleared.')
      setAnniversaryOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update your anniversary.', 'error')
    } finally {
      setSavingAnniversary(false)
    }
  }

  async function saveMilestone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || !dateValue) return
    setSavingMilestone(true)
    try {
      const targetIso = timeValue
        ? new Date(`${dateValue}T${timeValue}`).toISOString()
        : new Date(`${dateValue}T00:00:00`).toISOString()

      const payload = {
        title: title.trim(),
        target_date: targetIso,
        kind,
        category,
        note: note.trim() || null,
        is_recurring: isRecurring,
      }

      if (editingMilestone) {
        const { error: updateError } = await getSupabaseClient()
          .from('milestones')
          .update(payload)
          .eq('id', editingMilestone.id)
        if (updateError) throw updateError
        showToast('Date updated.')
      } else {
        const { error: insertError } = await getSupabaseClient().from('milestones').insert({
          ...payload,
          couple_id: couple.id,
          created_by: userId,
        })
        if (insertError) throw insertError
        notifyPartnerPush({
          title: `New ${kind === 'countdown' ? 'countdown' : 'milestone'} added ♡`,
          body: `${payload.title} • ${formatCalendarDate(payload.target_date)}`,
          url: '/app/memories?tab=countdowns',
          tag: 'us-milestone',
        })
        showToast('Added to your timeline.')
      }

      await queryClient.invalidateQueries({ queryKey: ['milestones', couple.id] })
      setEditorOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save this date.', 'error')
    } finally {
      setSavingMilestone(false)
    }
  }

  async function confirmDelete() {
    if (!deletingMilestone) return
    setDeleting(true)
    try {
      const { error: delError } = await getSupabaseClient()
        .from('milestones')
        .delete()
        .eq('id', deletingMilestone.id)
      if (delError) throw delError
      await queryClient.invalidateQueries({ queryKey: ['milestones', couple.id] })
      showToast('Removed from your timeline.')
      setDeletingMilestone(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove that date.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Featured Next Hello Card */}
      <Card className="overflow-hidden border-0 bg-gradient-to-br from-rose/20 via-card to-terracotta/10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-terracotta">
              <CalendarHeart className="h-3.5 w-3.5" /> Next hello
            </p>
            <h3 className="mt-1.5 font-display text-xl font-semibold text-ink dark:text-warm-100">
              {reunionParts && !reunionParts.isPast
                ? 'Counting down to being in the same room'
                : reunionParts?.isPast
                  ? 'Your reunion moment has arrived ♡'
                  : 'When do you see each other next?'}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {couple.next_reunion_at && (
              <button
                aria-label="Add next hello to calendar"
                className="grid h-9 w-9 place-items-center rounded-full bg-card/80 text-muted ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
                onClick={() => setCalendarEvent(makeReunionEvent(couple))}
                type="button"
              >
                <CalendarPlus className="h-4 w-4" />
              </button>
            )}
            <button
              aria-label="Edit next hello"
              className="grid h-9 w-9 place-items-center rounded-full bg-card/80 text-muted ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
              onClick={openReunionModal}
              type="button"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        </div>

        {reunionParts && !reunionParts.isPast ? (
          <>
            <div className="mt-4 grid grid-cols-4 gap-1.5 text-center sm:gap-2">
              {[
                { value: reunionParts.days, label: 'Days' },
                { value: reunionParts.hours, label: 'Hours' },
                { value: reunionParts.minutes, label: 'Mins' },
                { value: reunionParts.seconds, label: 'Secs' },
              ].map((unit) => (
                <div
                  className="min-w-0 rounded-2xl bg-card/85 px-1 py-2.5 ring-1 ring-black/5 dark:bg-white/5 dark:ring-white/10 sm:px-2 sm:py-3"
                  key={unit.label}
                >
                  <p className="truncate font-display text-xl font-semibold tabular-nums text-ink dark:text-warm-100 sm:text-2xl">
                    {String(unit.value).padStart(2, '0')}
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted sm:text-[11px]">{unit.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              <Clock3 className="h-3.5 w-3.5 text-terracotta" />
              {formatDateTime(couple.next_reunion_at!)}
            </p>
          </>
        ) : (
          <div className="mt-4">
            <p className="text-sm leading-6 text-muted">
              {reunionParts?.isPast
                ? `Planned for ${formatDateTime(couple.next_reunion_at!)}. Enjoy every second — or set the next one when you’re ready.`
                : 'Put a date on the calendar so both of you can watch the days shrink together.'}
            </p>
            <Button className="mt-4" onClick={openReunionModal} type="button" variant="secondary">
              <CalendarHeart className="h-4 w-4" />
              {couple.next_reunion_at ? 'Set next hello' : 'Add next hello'}
            </Button>
          </div>
        )}
      </Card>

      {/* Featured Anniversary Card */}
      <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sage/15 text-sage">
            <Heart className="h-5 w-5 fill-current" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sage">Our anniversary</p>
            {anniversaryStats ? (
              <>
                <p className="mt-1 font-display text-xl font-semibold text-ink dark:text-warm-100">
                  {anniversaryStats.totalDays.toLocaleString()} {anniversaryStats.totalDays === 1 ? 'day' : 'days'} together
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {anniversaryStats.summary} • Since {formatCalendarDate(couple.anniversary_date)}
                </p>
                <p className="mt-1 text-xs font-medium text-sage">
                  {anniversaryStats.daysToNext === 0
                    ? 'Happy anniversary today ♡'
                    : `Next anniversary in ${anniversaryStats.daysToNext} ${anniversaryStats.daysToNext === 1 ? 'day' : 'days'}`}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 font-semibold text-ink dark:text-warm-100">Keep track of how far you’ve come</p>
                <p className="mt-0.5 text-sm text-muted">Add the day your story began.</p>
              </>
            )}
          </div>
        </div>
        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          {couple.anniversary_date && (
            <button
              aria-label="Add anniversary to calendar"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-black/[0.04] text-muted transition hover:text-ink dark:bg-white/10 dark:hover:text-warm-100"
              onClick={() => setCalendarEvent(makeAnniversaryEvent(couple))}
              type="button"
            >
              <CalendarPlus className="h-4 w-4" />
            </button>
          )}
          <Button className="flex-1 sm:flex-initial" onClick={openAnniversaryModal} type="button" variant="secondary">
            {couple.anniversary_date ? 'Edit date' : 'Set date'}
          </Button>
        </div>
      </Card>

      {/* Custom Countdowns & Milestones */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter dates">
          {([
            ['all', 'All'],
            ['upcoming', 'Upcoming'],
            ['milestones', 'Milestones'],
          ] as const).map(([key, label]) => (
            <button
              aria-selected={filter === key}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
              }`}
              key={key}
              onClick={() => setFilter(key)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="min-h-10 px-3.5 py-2 text-xs"
            onClick={() => setSyncOpen(true)}
            type="button"
            variant="secondary"
          >
            <CalendarCheck2 className="h-4 w-4 text-sage" /> Sync calendars
          </Button>
          <Button className="min-h-10 px-4 py-2 text-xs" onClick={openAddModal} type="button">
            <Plus className="h-4 w-4" /> Add date
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50/70 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
          Could not load your dates yet: {error.message}
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((skeleton) => (
            <Card className="h-24 animate-pulse bg-card/70" key={skeleton}>
              <div className="h-4 w-36 rounded bg-black/5 dark:bg-white/10" />
              <div className="mt-3 h-3 w-52 rounded bg-black/5 dark:bg-white/10" />
            </Card>
          ))}
        </div>
      ) : filteredMilestones.length === 0 ? (
        <Card className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-sage/15 text-sage">
            <CalendarHeart className="h-6 w-6" />
          </div>
          <h4 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
            No dates saved here yet
          </h4>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
            Add your first call, favorite trips, birthdays, or upcoming visits so they’re always close.
          </p>
          <Button className="mt-4" onClick={openAddModal} type="button" variant="secondary">
            <Plus className="h-4 w-4" /> Add your first date
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredMilestones.map((item) => {
            const meta = categoryMeta[item.category] ?? categoryMeta.moment
            const Icon = meta.icon
            const rel = formatRelativeDaysLabel(item.target_date, item.is_recurring)
            return (
              <Card className="flex items-start justify-between gap-3" key={item.id}>
                <div className="flex min-w-0 items-start gap-3.5">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${meta.tint}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="break-words font-semibold text-ink dark:text-warm-100">{item.title}</h4>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          rel.isToday
                            ? 'bg-accent text-white'
                            : rel.isFuture
                              ? 'bg-sage/15 text-sage'
                              : 'bg-black/5 text-muted dark:bg-white/10'
                        }`}
                      >
                        {rel.label}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>{formatCalendarDate(item.target_date)}</span>
                      <span>•</span>
                      <span>{meta.label}</span>
                      {item.is_recurring && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-accent">
                            <Repeat className="h-3 w-3" /> Yearly
                          </span>
                        </>
                      )}
                      <span>•</span>
                      <span>By {formatAuthor(item.created_by, userId, partnerName)}</span>
                    </p>
                    {item.note && (
                      <p className="mt-2 break-words text-sm leading-5 text-ink/85 dark:text-warm-100/85">{item.note}</p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  <button
                    aria-label={`Add ${item.title} to calendar`}
                    className="rounded-full p-1.5 text-muted transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-warm-100 sm:p-2"
                    onClick={() => setCalendarEvent(makeMilestoneEvent(item))}
                    type="button"
                  >
                    <CalendarPlus className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Edit ${item.title}`}
                    className="rounded-full p-1.5 text-muted transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-warm-100 sm:p-2"
                    onClick={() => openEditModal(item)}
                    type="button"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Delete ${item.title}`}
                    className="rounded-full p-1.5 text-muted transition hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300 sm:p-2"
                    onClick={() => setDeletingMilestone(item)}
                    type="button"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Next Hello Modal */}
      <Modal onClose={() => setReunionOpen(false)} open={reunionOpen} title="Your next hello">
        <form className="space-y-4" onSubmit={saveReunion}>
          <Input
            hint="Pick the date and time you’ll reunite. Both of you will see the live countdown."
            label="Reunion date & time"
            onChange={(event) => setReunionInput(event.target.value)}
            required
            type="datetime-local"
            value={reunionInput}
          />
          <div className="flex flex-wrap gap-2 pt-1">
            {couple.next_reunion_at && (
              <Button busy={savingReunion} onClick={() => void clearReunion()} type="button" variant="ghost">
                Clear
              </Button>
            )}
            <Button busy={savingReunion} className="ml-auto flex-1" type="submit">
              Save countdown
            </Button>
          </div>
        </form>
      </Modal>

      {/* Anniversary Modal */}
      <Modal onClose={() => setAnniversaryOpen(false)} open={anniversaryOpen} title="Your anniversary">
        <form className="space-y-4" onSubmit={saveAnniversary}>
          <Input
            hint="The day your story officially started."
            label="Anniversary date"
            onChange={(event) => setAnniversaryInput(event.target.value)}
            type="date"
            value={anniversaryInput}
          />
          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setAnniversaryOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={savingAnniversary} className="flex-1" type="submit">
              Save date
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Milestone Modal */}
      <Modal
        onClose={() => setEditorOpen(false)}
        open={editorOpen}
        title={editingMilestone ? 'Edit date' : 'Add a countdown or milestone'}
      >
        <form className="space-y-4" onSubmit={saveMilestone}>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['countdown', 'Countdown'],
              ['milestone', 'Milestone'],
            ] as const).map(([key, label]) => (
              <button
                aria-pressed={kind === key}
                className={`min-h-11 rounded-2xl text-sm font-semibold ring-1 transition ${
                  kind === key
                    ? 'bg-accent text-white ring-accent'
                    : 'bg-card text-muted ring-black/10 dark:ring-white/10'
                }`}
                key={key}
                onClick={() => setKind(key)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            label="Title"
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={kind === 'countdown' ? 'Summer trip to Lisbon' : 'Our first late-night call'}
            required
            value={title}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Date"
              onChange={(event) => setDateValue(event.target.value)}
              required
              type="date"
              value={dateValue}
            />
            <Input
              label="Time (optional)"
              onChange={(event) => setTimeValue(event.target.value)}
              type="time"
              value={timeValue}
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-ink dark:text-warm-100">Category</p>
            <div className="flex flex-wrap gap-2">
              {(Object.entries(categoryMeta) as Array<[MilestoneCategory, (typeof categoryMeta)[MilestoneCategory]]>).map(
                ([key, meta]) => (
                  <button
                    aria-pressed={category === key}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                      category === key
                        ? 'bg-accent text-white ring-accent'
                        : 'bg-card text-muted ring-black/10 dark:ring-white/10'
                    }`}
                    key={key}
                    onClick={() => setCategory(key)}
                    type="button"
                  >
                    {meta.label}
                  </button>
                ),
              )}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-black/[0.03] px-4 py-3 text-sm text-ink dark:bg-white/5 dark:text-warm-100">
            <input
              checked={isRecurring}
              className="h-4 w-4 accent-[var(--accent)]"
              onChange={(event) => setIsRecurring(event.target.checked)}
              type="checkbox"
            />
            <span>Repeat every year (birthdays, anniversaries)</span>
          </label>

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <span>Little note (optional)</span>
            <textarea
              className="min-h-20 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
              maxLength={400}
              onChange={(event) => setNote(event.target.value)}
              placeholder="A detail you never want to forget…"
              value={note}
            />
          </label>

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setEditorOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={savingMilestone} className="flex-1" type="submit">
              {editingMilestone ? 'Save changes' : 'Save date'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal onClose={() => setDeletingMilestone(null)} open={Boolean(deletingMilestone)} title="Remove this date?">
        <p className="text-sm leading-6 text-muted">
          “{deletingMilestone?.title}” will be removed from your shared timeline.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setDeletingMilestone(null)} type="button" variant="secondary">
            Keep it
          </Button>
          <Button busy={deleting} className="flex-1" onClick={() => void confirmDelete()} type="button" variant="danger">
            Remove
          </Button>
        </div>
      </Modal>

      {/* Calendar Sync & Per-Event Add Modals */}
      <CalendarSyncModal
        capsules={capsules}
        couple={couple}
        milestones={milestones}
        onClose={() => setSyncOpen(false)}
        open={syncOpen}
      />
      <AddEventToCalendarModal event={calendarEvent} onClose={() => setCalendarEvent(null)} />
    </div>
  )
}
