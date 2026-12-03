import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  CalendarPlus,
  Hourglass,
  Lock,
  MailOpen,
  MessageCircleHeart,
  Pencil,
  Plus,
  Quote,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { makeCapsuleUnlockEvent, type CalendarEventItem } from '../../lib/calendar'
import type { InsideJoke, TimeCapsule } from '../../lib/database.types'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import { AddEventToCalendarModal } from './CalendarSyncModal'
import {
  formatAuthor,
  formatCalendarDate,
  formatDateTime,
  getCountdownParts,
  toDateInputValue,
  toDateTimeLocalValue,
} from './utils'

interface JokesAndCapsulesSectionProps {
  coupleId: string
  userId: string
  partnerName?: string
  jokes: InsideJoke[]
  capsules: TimeCapsule[]
  jokesLoading: boolean
  capsulesLoading: boolean
  jokesError: Error | null
  capsulesError: Error | null
}

const JOKE_TAG_PRESETS = ['Late night call', 'Trip', 'Nickname', 'Typo', 'Date night', 'Random']

function offsetIsoLocal(days: number): string {
  const date = new Date(Date.now() + days * 86400000)
  date.setHours(9, 0, 0, 0)
  return toDateTimeLocalValue(date.toISOString())
}

export function JokesAndCapsulesSection({
  coupleId,
  userId,
  partnerName,
  jokes,
  capsules,
  jokesLoading,
  capsulesLoading,
  jokesError,
  capsulesError,
}: JokesAndCapsulesSectionProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [subTab, setSubTab] = useState<'jokes' | 'capsules'>('jokes')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [jokeSearch, setJokeSearch] = useState('')

  // Add / edit joke modal
  const [jokeModalOpen, setJokeModalOpen] = useState(false)
  const [editingJoke, setEditingJoke] = useState<InsideJoke | null>(null)
  const [phrase, setPhrase] = useState('')
  const [contextTag, setContextTag] = useState('')
  const [backstory, setBackstory] = useState('')
  const [happenedOn, setHappenedOn] = useState('')
  const [savingJoke, setSavingJoke] = useState(false)
  const [deletingJoke, setDeletingJoke] = useState<InsideJoke | null>(null)

  // Add capsule modal
  const [capsuleModalOpen, setCapsuleModalOpen] = useState(false)
  const [capsuleTitle, setCapsuleTitle] = useState('')
  const [capsuleMessage, setCapsuleMessage] = useState('')
  const [unlockInput, setUnlockInput] = useState('')
  const [savingCapsule, setSavingCapsule] = useState(false)

  // Unseal / read capsule modal
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [readingCapsule, setReadingCapsule] = useState<TimeCapsule | null>(null)
  const [deletingCapsule, setDeletingCapsule] = useState<TimeCapsule | null>(null)
  const [calendarEvent, setCalendarEvent] = useState<CalendarEventItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const readyCapsules = useMemo(
    () => capsules.filter((c) => !c.opened_at && new Date(c.unlock_at).getTime() <= nowMs),
    [capsules, nowMs],
  )

  const sealedCapsules = useMemo(
    () => capsules.filter((c) => !c.opened_at && new Date(c.unlock_at).getTime() > nowMs),
    [capsules, nowMs],
  )

  const openedCapsules = useMemo(
    () =>
      capsules
        .filter((c) => Boolean(c.opened_at))
        .sort((a, b) => new Date(b.opened_at!).getTime() - new Date(a.opened_at!).getTime()),
    [capsules],
  )

  const filteredJokes = useMemo(() => {
    const q = jokeSearch.trim().toLowerCase()
    if (!q) return jokes
    return jokes.filter(
      (j) =>
        j.phrase.toLowerCase().includes(q) ||
        (j.backstory && j.backstory.toLowerCase().includes(q)) ||
        (j.context_tag && j.context_tag.toLowerCase().includes(q)),
    )
  }, [jokes, jokeSearch])

  function openAddJoke() {
    setEditingJoke(null)
    setPhrase('')
    setContextTag('')
    setBackstory('')
    setHappenedOn(toDateInputValue())
    setJokeModalOpen(true)
  }

  function openEditJoke(joke: InsideJoke) {
    setEditingJoke(joke)
    setPhrase(joke.phrase)
    setContextTag(joke.context_tag ?? '')
    setBackstory(joke.backstory ?? '')
    setHappenedOn(joke.happened_on ?? '')
    setJokeModalOpen(true)
  }

  function openAddCapsule() {
    setCapsuleTitle('')
    setCapsuleMessage('')
    setUnlockInput(offsetIsoLocal(30))
    setCapsuleModalOpen(true)
  }

  async function saveJoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!phrase.trim()) return
    setSavingJoke(true)
    try {
      const payload = {
        phrase: phrase.trim(),
        context_tag: contextTag.trim() || null,
        backstory: backstory.trim() || null,
        happened_on: happenedOn || null,
      }
      if (editingJoke) {
        const { error } = await getSupabaseClient()
          .from('inside_jokes')
          .update(payload)
          .eq('id', editingJoke.id)
        if (error) throw error
        showToast('Inside joke updated.')
      } else {
        const { error } = await getSupabaseClient().from('inside_jokes').insert({
          ...payload,
          couple_id: coupleId,
          created_by: userId,
        })
        if (error) throw error
        notifyPartnerPush({
          title: 'New inside joke saved ♡',
          body: `“${payload.phrase}”`,
          url: '/app/memories?tab=vault',
          tag: 'us-joke',
        })
        showToast('Saved to your vault.')
      }
      await queryClient.invalidateQueries({ queryKey: ['inside_jokes', coupleId] })
      setJokeModalOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save this inside joke.', 'error')
    } finally {
      setSavingJoke(false)
    }
  }

  async function confirmDeleteJoke() {
    if (!deletingJoke) return
    setDeleting(true)
    try {
      const { error } = await getSupabaseClient().from('inside_jokes').delete().eq('id', deletingJoke.id)
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['inside_jokes', coupleId] })
      showToast('Inside joke removed.')
      setDeletingJoke(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove that joke.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  async function saveCapsule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!capsuleTitle.trim() || !capsuleMessage.trim() || !unlockInput) return
    const unlockDate = new Date(unlockInput)
    if (Number.isNaN(unlockDate.getTime())) {
      showToast('Please choose a valid unlock date and time.', 'error')
      return
    }
    setSavingCapsule(true)
    try {
      const { error } = await getSupabaseClient().from('time_capsules').insert({
        couple_id: coupleId,
        created_by: userId,
        title: capsuleTitle.trim(),
        message: capsuleMessage.trim(),
        unlock_at: unlockDate.toISOString(),
      })
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['time_capsules', coupleId] })
      notifyPartnerPush({
        title: 'A time capsule was sealed ♡',
        body: `“${capsuleTitle.trim()}” unlocks on ${formatDateTime(unlockDate.toISOString())}.`,
        url: '/app/memories?tab=vault',
        tag: 'us-capsule-sealed',
      })
      showToast('Time capsule sealed ♡')
      setCapsuleModalOpen(false)
      setSubTab('capsules')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not seal this time capsule.', 'error')
    } finally {
      setSavingCapsule(false)
    }
  }

  async function breakSeal(capsule: TimeCapsule) {
    setOpeningId(capsule.id)
    try {
      const { data, error } = await getSupabaseClient().rpc('open_time_capsule', {
        capsule_id: capsule.id,
      })
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['time_capsules', coupleId] })
      setReadingCapsule(data ?? { ...capsule, opened_at: new Date().toISOString() })
      notifyPartnerPush({
        title: 'Time capsule opened ♡',
        body: `“${capsule.title}” has been unsealed — come read the letter!`,
        url: '/app/memories?tab=vault',
        tag: `us-capsule-open-${capsule.id}`,
      })
      showToast('Seal broken — enjoy your letter ♡')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open this capsule yet.', 'error')
    } finally {
      setOpeningId(null)
    }
  }

  async function confirmDeleteCapsule() {
    if (!deletingCapsule) return
    setDeleting(true)
    try {
      const { error } = await getSupabaseClient().from('time_capsules').delete().eq('id', deletingCapsule.id)
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['time_capsules', coupleId] })
      if (readingCapsule?.id === deletingCapsule.id) setReadingCapsule(null)
      showToast('Time capsule removed.')
      setDeletingCapsule(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove that capsule.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Ready-to-open Time Capsule Alert */}
      {readyCapsules.length > 0 && (
        <Card className="border-terracotta/25 bg-gradient-to-br from-rose/20 via-card to-terracotta/15">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-terracotta text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                  Ready to unseal
                </p>
                <h3 className="mt-0.5 font-display text-lg font-semibold text-ink dark:text-warm-100">
                  {readyCapsules.length === 1
                    ? `“${readyCapsules[0].title}” is unlocked!`
                    : `${readyCapsules.length} time capsules are ready to open!`}
                </h3>
              </div>
            </div>
            <Button
              busy={openingId === readyCapsules[0].id}
              onClick={() => {
                setSubTab('capsules')
                void breakSeal(readyCapsules[0])
              }}
              type="button"
            >
              <MailOpen className="h-4 w-4" /> Break the seal
            </Button>
          </div>
        </Card>
      )}

      {/* Sub-tab Switcher & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5" role="tablist" aria-label="Vault sections">
          <button
            aria-selected={subTab === 'jokes'}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'jokes'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
            }`}
            onClick={() => setSubTab('jokes')}
            role="tab"
            type="button"
          >
            Inside jokes ({jokes.length})
          </button>
          <button
            aria-selected={subTab === 'capsules'}
            className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'capsules'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
            }`}
            onClick={() => setSubTab('capsules')}
            role="tab"
            type="button"
          >
            Time capsules ({capsules.length})
            {readyCapsules.length > 0 && (
              <span
                aria-label="Unlocked capsule waiting"
                className="ml-1.5 inline-block h-2 w-2 rounded-full bg-terracotta ring-2 ring-white dark:ring-plum"
              />
            )}
          </button>
        </div>

        <Button
          className="min-h-10 px-4 py-2 text-xs"
          onClick={subTab === 'jokes' ? openAddJoke : openAddCapsule}
          type="button"
        >
          <Plus className="h-4 w-4" />
          {subTab === 'jokes' ? 'Add joke' : 'Seal capsule'}
        </Button>
      </div>

      {/* INSIDE JOKES VIEW */}
      {subTab === 'jokes' && (
        <div className="space-y-3">
          {jokesError && (
            <Card className="border-red-200 bg-red-50/70 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
              Could not load your inside jokes: {jokesError.message}
            </Card>
          )}

          {jokes.length >= 3 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                aria-label="Search inside jokes"
                className="w-full rounded-2xl border border-black/5 bg-card py-2.5 pl-10 pr-4 text-sm text-ink shadow-cozy outline-none transition placeholder:text-muted focus:border-accent dark:border-white/10 dark:text-warm-100"
                onChange={(event) => setJokeSearch(event.target.value)}
                placeholder="Search quotes, tags, or stories…"
                type="search"
                value={jokeSearch}
              />
            </div>
          )}

          {jokesLoading ? (
            <div className="space-y-3">
              {[1, 2].map((skeleton) => (
                <Card className="h-24 animate-pulse bg-card/70" key={skeleton}>
                  <div className="h-4 w-44 rounded bg-black/5 dark:bg-white/10" />
                  <div className="mt-3 h-3 w-64 rounded bg-black/5 dark:bg-white/10" />
                </Card>
              ))}
            </div>
          ) : filteredJokes.length === 0 ? (
            <Card className="text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose/20 text-terracotta">
                <MessageCircleHeart className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
                {jokeSearch.trim() ? 'No matching jokes found' : 'Save the things only you two get'}
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                {jokeSearch.trim()
                  ? 'Try another word or clear your search.'
                  : 'Misheard lyrics, silly nicknames, typos that stuck forever — keep them here before they fade.'}
              </p>
              {!jokeSearch.trim() && (
                <Button className="mt-4" onClick={openAddJoke} type="button" variant="secondary">
                  <Plus className="h-4 w-4" /> Save your first joke
                </Button>
              )}
            </Card>
          ) : (
            filteredJokes.map((joke) => (
              <Card className="relative overflow-hidden" key={joke.id}>
                <Quote
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -top-2 h-16 w-16 rotate-12 text-accent/[0.07]"
                />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {joke.context_tag && (
                      <span className="inline-block rounded-full bg-sage/15 px-2.5 py-0.5 text-[11px] font-semibold text-sage">
                        {joke.context_tag}
                      </span>
                    )}
                    <p className="mt-2 break-words font-display text-lg leading-snug text-ink dark:text-warm-100">
                      “{joke.phrase}”
                    </p>
                    {joke.backstory && (
                      <p className="mt-2 break-words text-sm leading-6 text-muted">{joke.backstory}</p>
                    )}
                    <p className="mt-3 text-xs text-muted">
                      {[
                        joke.happened_on ? formatCalendarDate(joke.happened_on) : null,
                        `Saved by ${formatAuthor(joke.created_by, userId, partnerName)}`,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      aria-label={`Edit "${joke.phrase}"`}
                      className="rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10"
                      onClick={() => openEditJoke(joke)}
                      type="button"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      aria-label={`Delete "${joke.phrase}"`}
                      className="rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                      onClick={() => setDeletingJoke(joke)}
                      type="button"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TIME CAPSULES VIEW */}
      {subTab === 'capsules' && (
        <div className="space-y-4">
          {capsulesError && (
            <Card className="border-red-200 bg-red-50/70 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
              Could not load your time capsules: {capsulesError.message}
            </Card>
          )}

          {capsulesLoading ? (
            <div className="space-y-3">
              {[1, 2].map((skeleton) => (
                <Card className="h-24 animate-pulse bg-card/70" key={skeleton}>
                  <div className="h-4 w-40 rounded bg-black/5 dark:bg-white/10" />
                  <div className="mt-3 h-3 w-56 rounded bg-black/5 dark:bg-white/10" />
                </Card>
              ))}
            </div>
          ) : capsules.length === 0 ? (
            <Card className="text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-terracotta/15 text-terracotta">
                <Hourglass className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
                Write a letter to your future selves
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                Seal a note for your next anniversary, a future trip, or a random Tuesday next year. It stays locked until the day arrives.
              </p>
              <Button className="mt-4" onClick={openAddCapsule} type="button" variant="secondary">
                <Lock className="h-4 w-4" /> Seal your first capsule
              </Button>
            </Card>
          ) : (
            <>
              {/* Ready to open */}
              {readyCapsules.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
                    Ready to unseal
                  </p>
                  {readyCapsules.map((capsule) => (
                    <Card
                      className="border-terracotta/25 bg-gradient-to-br from-rose/15 to-card"
                      key={capsule.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-terracotta/15 text-terracotta">
                            <MailOpen className="h-5 w-5" />
                          </span>
                          <div>
                            <h4 className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                              {capsule.title}
                            </h4>
                            <p className="mt-0.5 text-xs text-muted">
                              Sealed by {formatAuthor(capsule.created_by, userId, partnerName)} • Unlocked{' '}
                              {formatDateTime(capsule.unlock_at)}
                            </p>
                          </div>
                        </div>
                        <button
                          aria-label={`Delete "${capsule.title}"`}
                          className="rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                          onClick={() => setDeletingCapsule(capsule)}
                          type="button"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <Button
                        busy={openingId === capsule.id}
                        className="mt-4 w-full sm:w-auto"
                        onClick={() => void breakSeal(capsule)}
                        type="button"
                      >
                        <Sparkles className="h-4 w-4" /> Break the seal & read
                      </Button>
                    </Card>
                  ))}
                </div>
              )}

              {/* Still sealed */}
              {sealedCapsules.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                    Sealed envelopes
                  </p>
                  {sealedCapsules.map((capsule) => {
                    const parts = getCountdownParts(capsule.unlock_at, nowMs)
                    const countdownLabel =
                      parts.days > 0
                        ? `Unlocks in ${parts.days} ${parts.days === 1 ? 'day' : 'days'}`
                        : parts.hours > 0
                          ? `Unlocks in ${parts.hours} ${parts.hours === 1 ? 'hour' : 'hours'}`
                          : `Unlocks in ${Math.max(1, parts.minutes)} mins`

                    return (
                      <Card className="flex items-start justify-between gap-3" key={capsule.id}>
                        <div className="flex min-w-0 items-start gap-3.5">
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-black/[0.04] text-terracotta dark:bg-white/10">
                            <Lock className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <h4 className="font-display text-base font-semibold text-ink dark:text-warm-100">
                              {capsule.title}
                            </h4>
                            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-sage/15 px-2.5 py-0.5 text-[11px] font-semibold text-sage">
                              <Hourglass className="h-3 w-3" /> {countdownLabel}
                            </p>
                            <p className="mt-1.5 text-xs text-muted">
                              Sealed by {formatAuthor(capsule.created_by, userId, partnerName)} • Opens{' '}
                              {formatDateTime(capsule.unlock_at)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            aria-label={`Add "${capsule.title}" unlock date to calendar`}
                            className="rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-warm-100"
                            onClick={() => setCalendarEvent(makeCapsuleUnlockEvent(capsule))}
                            type="button"
                          >
                            <CalendarPlus className="h-4 w-4" />
                          </button>
                          <button
                            aria-label={`Delete "${capsule.title}"`}
                            className="rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                            onClick={() => setDeletingCapsule(capsule)}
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

              {/* Opened letters */}
              {openedCapsules.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sage">
                    Opened letters
                  </p>
                  {openedCapsules.map((capsule) => (
                    <Card
                      className="cursor-pointer transition hover:border-accent/25"
                      key={capsule.id}
                      onClick={() => setReadingCapsule(capsule)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                            {capsule.title}
                          </h4>
                          <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted">
                            {capsule.message}
                          </p>
                          <p className="mt-2.5 text-xs text-muted">
                            From {formatAuthor(capsule.created_by, userId, partnerName)} • Written{' '}
                            {formatCalendarDate(capsule.created_at)} • Opened {formatCalendarDate(capsule.opened_at)}
                          </p>
                        </div>
                        <button
                          aria-label={`Delete "${capsule.title}"`}
                          className="shrink-0 rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                          onClick={(event) => {
                            event.stopPropagation()
                            setDeletingCapsule(capsule)
                          }}
                          type="button"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Add / Edit Inside Joke Modal */}
      <Modal
        onClose={() => setJokeModalOpen(false)}
        open={jokeModalOpen}
        title={editingJoke ? 'Edit inside joke' : 'Save an inside joke'}
      >
        <form className="space-y-4" onSubmit={saveJoke}>
          <Input
            label="The quote or phrase"
            maxLength={140}
            onChange={(event) => setPhrase(event.target.value)}
            placeholder="“Is that a pigeon or a tiny airplane?”"
            required
            value={phrase}
          />

          <div className="space-y-2">
            <p className="text-sm font-medium text-ink dark:text-warm-100">Context tag (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {JOKE_TAG_PRESETS.map((tag) => (
                <button
                  aria-pressed={contextTag === tag}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${
                    contextTag === tag
                      ? 'bg-accent text-white ring-accent'
                      : 'bg-card text-muted ring-black/10 dark:ring-white/10'
                  }`}
                  key={tag}
                  onClick={() => setContextTag((curr) => (curr === tag ? '' : tag))}
                  type="button"
                >
                  {tag}
                </button>
              ))}
            </div>
            <input
              aria-label="Custom tag"
              className="w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
              maxLength={40}
              onChange={(event) => setContextTag(event.target.value)}
              placeholder="Or type your own tag…"
              value={contextTag}
            />
          </div>

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <span>The backstory (optional)</span>
            <textarea
              className="min-h-24 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
              maxLength={600}
              onChange={(event) => setBackstory(event.target.value)}
              placeholder="How did this start so we never forget?"
              value={backstory}
            />
          </label>

          <Input
            label="When it happened (optional)"
            onChange={(event) => setHappenedOn(event.target.value)}
            type="date"
            value={happenedOn}
          />

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setJokeModalOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={savingJoke} className="flex-1" type="submit">
              {editingJoke ? 'Save changes' : 'Save joke'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Seal Time Capsule Modal */}
      <Modal onClose={() => setCapsuleModalOpen(false)} open={capsuleModalOpen} title="Seal a time capsule">
        <form className="space-y-4" onSubmit={saveCapsule}>
          <Input
            label="Envelope title"
            maxLength={120}
            onChange={(event) => setCapsuleTitle(event.target.value)}
            placeholder="Open on our next anniversary"
            required
            value={capsuleTitle}
          />

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <span className="flex items-center justify-between">
              <span>Your letter</span>
              <span className="text-xs font-normal text-muted">{capsuleMessage.length}/2000</span>
            </span>
            <textarea
              className="min-h-32 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal leading-6 text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
              maxLength={2000}
              onChange={(event) => setCapsuleMessage(event.target.value)}
              placeholder="Write something warm for future you and your person…"
              required
              value={capsuleMessage}
            />
          </label>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">Quick unlock presets</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'In 1 week', days: 7 },
                { label: 'In 1 month', days: 30 },
                { label: 'In 6 months', days: 180 },
                { label: 'In 1 year', days: 365 },
              ].map((preset) => (
                <button
                  className="rounded-full bg-black/[0.04] px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-accent/15 hover:text-accent dark:bg-white/10 dark:text-warm-100"
                  key={preset.label}
                  onClick={() => setUnlockInput(offsetIsoLocal(preset.days))}
                  type="button"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <Input
            hint="Stays sealed for both of you until this moment arrives."
            label="Unlock date & time"
            onChange={(event) => setUnlockInput(event.target.value)}
            required
            type="datetime-local"
            value={unlockInput}
          />

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setCapsuleModalOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={savingCapsule} className="flex-1" type="submit">
              <Lock className="h-4 w-4" /> Seal capsule
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reading Opened Capsule Modal */}
      <Modal
        onClose={() => setReadingCapsule(null)}
        open={Boolean(readingCapsule)}
        title={readingCapsule?.title ?? 'Time capsule'}
      >
        {readingCapsule && (
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
            initial={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25 }}
          >
            <div className="rounded-2xl border border-terracotta/15 bg-gradient-to-br from-cream/70 to-card p-5 dark:from-white/5 dark:to-card">
              <p className="break-words whitespace-pre-wrap font-display text-base leading-7 text-ink dark:text-warm-100">
                {readingCapsule.message}
              </p>
            </div>
            <p className="text-xs text-muted">
              Written by {formatAuthor(readingCapsule.created_by, userId, partnerName)} on{' '}
              {formatCalendarDate(readingCapsule.created_at)}
              {readingCapsule.opened_at ? ` • Unsealed ${formatDateTime(readingCapsule.opened_at)}` : ''}
            </p>
            <Button className="w-full" onClick={() => setReadingCapsule(null)} type="button" variant="secondary">
              Close letter
            </Button>
          </motion.div>
        )}
      </Modal>

      {/* Delete Joke Confirmation */}
      <Modal onClose={() => setDeletingJoke(null)} open={Boolean(deletingJoke)} title="Remove this inside joke?">
        <p className="text-sm leading-6 text-muted">
          “{deletingJoke?.phrase}” will be removed from your shared vault.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setDeletingJoke(null)} type="button" variant="secondary">
            Keep it
          </Button>
          <Button busy={deleting} className="flex-1" onClick={() => void confirmDeleteJoke()} type="button" variant="danger">
            Remove
          </Button>
        </div>
      </Modal>

      {/* Delete Capsule Confirmation */}
      <Modal
        onClose={() => setDeletingCapsule(null)}
        open={Boolean(deletingCapsule)}
        title="Remove this time capsule?"
      >
        <p className="text-sm leading-6 text-muted">
          “{deletingCapsule?.title}” will be removed permanently.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setDeletingCapsule(null)} type="button" variant="secondary">
            Keep it
          </Button>
          <Button busy={deleting} className="flex-1" onClick={() => void confirmDeleteCapsule()} type="button" variant="danger">
            Remove
          </Button>
        </div>
      </Modal>

      <AddEventToCalendarModal event={calendarEvent} onClose={() => setCalendarEvent(null)} />
    </div>
  )
}
