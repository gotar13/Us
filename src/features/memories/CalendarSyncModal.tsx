import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Calendar,
  CalendarCheck2,
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import type { Couple, Milestone, TimeCapsule } from '../../lib/database.types'
import { getSupabaseClient } from '../../lib/supabase'
import {
  buildCoupleCalendarEvents,
  buildGoogleCalendarUrl,
  downloadIcsFile,
  getCalendarFeedUrls,
  type CalendarEventItem,
} from '../../lib/calendar'

interface CalendarSyncModalProps {
  open: boolean
  onClose: () => void
  couple: Couple
  milestones: Milestone[]
  capsules: TimeCapsule[]
}

export function CalendarSyncModal({
  open,
  onClose,
  couple,
  milestones,
  capsules,
}: CalendarSyncModalProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [copied, setCopied] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [rotating, setRotating] = useState(false)

  const allEvents = useMemo(
    () => buildCoupleCalendarEvents({ couple, milestones, capsules }),
    [couple, milestones, capsules],
  )

  const feedUrls = useMemo(
    () => (couple.calendar_token ? getCalendarFeedUrls(couple.calendar_token) : null),
    [couple.calendar_token],
  )

  async function copyFeedUrl() {
    if (!feedUrls) return
    try {
      await navigator.clipboard.writeText(feedUrls.httpsUrl)
      setCopied(true)
      showToast('Calendar feed link copied.')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      showToast('Could not copy link — select and copy it manually.', 'error')
    }
  }

  function exportAll() {
    if (allEvents.length === 0) {
      showToast('Add a reunion date, anniversary, or milestone first.', 'error')
      return
    }
    downloadIcsFile(allEvents, 'us-shared-dates.ics')
    showToast(`Exported ${allEvents.length} ${allEvents.length === 1 ? 'date' : 'dates'} (.ics).`)
  }

  async function resetToken() {
    setRotating(true)
    try {
      const { error } = await getSupabaseClient().rpc('regenerate_calendar_token')
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['couple'] })
      showToast('Created a fresh private calendar link.')
      setConfirmReset(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not rotate calendar link.', 'error')
    } finally {
      setRotating(false)
    }
  }

  return (
    <Modal onClose={onClose} open={open} title="Connect your calendars">
      <div className="space-y-5">
        <p className="text-sm leading-6 text-muted">
          Keep your anniversary, next hello, milestones, and time capsule unlock reminders right inside Apple Calendar or Google Calendar.
        </p>

        {/* Live Auto-Sync Section */}
        <div className="space-y-3 rounded-2xl border border-black/5 bg-black/[0.025] p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100">
            <CalendarCheck2 className="h-4 w-4 text-sage" /> Live auto-sync subscription
          </div>

          {feedUrls ? (
            <>
              <p className="text-xs leading-5 text-muted">
                Subscribe once and new dates you add in Us appear automatically in your calendar.
              </p>

              <div className="grid gap-2 sm:grid-cols-2">
                <a
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95"
                  href={feedUrls.webcalUrl}
                >
                  <Calendar className="h-4 w-4" /> Apple Calendar
                </a>
                <a
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/90 px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-black/10 transition hover:bg-white dark:bg-white/10 dark:text-warm-100 dark:ring-white/10 dark:hover:bg-white/15"
                  href={feedUrls.googleSubscribeUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ExternalLink className="h-4 w-4" /> Google Calendar
                </a>
              </div>

              {feedUrls.isLocalhost && (
                <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-900 dark:text-amber-200">
                  Live subscriptions need your deployed HTTPS app URL (Apple/Google servers can’t reach localhost). Instant download and single-event buttons below work right away locally too.
                </p>
              )}

              <div className="min-w-0 space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-muted">Private feed URL (keep between the two of you)</p>
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    aria-label="Private calendar feed URL"
                    className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-card px-3 py-2 text-xs text-muted outline-none dark:border-white/10"
                    onFocus={(event) => event.currentTarget.select()}
                    readOnly
                    type="text"
                    value={feedUrls.httpsUrl}
                  />
                  <button
                    aria-label="Copy feed URL"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-card px-3 text-xs font-semibold text-ink ring-1 ring-black/10 transition hover:bg-black/5 dark:text-warm-100 dark:ring-white/10"
                    onClick={() => void copyFeedUrl()}
                    type="button"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-sage" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                {confirmReset ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                    <span>Old subscribed calendars will stop updating.</span>
                    <div className="flex gap-1.5">
                      <button
                        className="rounded-lg px-2.5 py-1 font-semibold hover:bg-black/5"
                        onClick={() => setConfirmReset(false)}
                        type="button"
                      >
                        Cancel
                      </button>
                      <button
                        className="rounded-lg bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                        disabled={rotating}
                        onClick={() => void resetToken()}
                        type="button"
                      >
                        {rotating ? 'Resetting…' : 'Reset link'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink dark:hover:text-warm-100"
                    onClick={() => setConfirmReset(true)}
                    type="button"
                  >
                    <RefreshCw className="h-3 w-3" /> Regenerate private link
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs leading-5 text-muted">
              Run <code className="rounded bg-black/5 px-1.5 py-0.5 dark:bg-white/10">005_calendar_sync.sql</code> in Supabase to enable live auto-syncing Apple & Google Calendar subscriptions. Instant export below works right now!
            </p>
          )}
        </div>

        {/* One-Tap Export Section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold text-ink dark:text-warm-100">One-time import</span>
            <span>
              {allEvents.length} {allEvents.length === 1 ? 'date' : 'dates'} ready
            </span>
          </div>
          <Button
            className="w-full"
            disabled={allEvents.length === 0}
            onClick={exportAll}
            type="button"
            variant="secondary"
          >
            <Download className="h-4 w-4" /> Download all dates (.ics)
          </Button>
          <p className="text-xs text-muted">
            Opens natively in Apple Calendar on iPhone/Mac, or import into Google Calendar & Outlook.
          </p>
        </div>
      </div>
    </Modal>
  )
}

interface AddEventToCalendarModalProps {
  event: CalendarEventItem | null
  onClose: () => void
}

export function AddEventToCalendarModal({ event, onClose }: AddEventToCalendarModalProps) {
  const { showToast } = useToast()

  if (!event) return null

  const googleUrl = buildGoogleCalendarUrl(event)

  function handleAppleDownload() {
    if (!event) return
    const safeName = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    downloadIcsFile([event], `${safeName || 'us-date'}.ics`)
    showToast('Downloaded .ics file for Apple Calendar.')
    onClose()
  }

  return (
    <Modal onClose={onClose} open={Boolean(event)} title="Add to calendar">
      <div className="space-y-4">
        <div className="rounded-2xl bg-black/[0.03] px-4 py-3 dark:bg-white/5">
          <p className="font-display text-base font-semibold text-ink dark:text-warm-100">{event.title}</p>
          <p className="mt-0.5 text-xs text-muted">
            {event.isRecurring ? 'Repeats every year • ' : ''}
            {event.isAllDay ? 'All-day event' : 'Includes reminder alert'}
          </p>
        </div>

        <div className="space-y-2.5">
          <Button className="w-full" onClick={handleAppleDownload} type="button">
            <Calendar className="h-4 w-4" /> Add to Apple Calendar (.ics)
          </Button>
          <a
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white/80 px-5 py-3 text-sm font-semibold text-ink ring-1 ring-black/5 transition hover:bg-white dark:bg-white/10 dark:text-warm-100 dark:ring-white/10 dark:hover:bg-white/15"
            href={googleUrl}
            onClick={onClose}
            rel="noopener noreferrer"
            target="_blank"
          >
            <ExternalLink className="h-4 w-4" /> Add to Google Calendar
          </a>
        </div>
      </div>
    </Modal>
  )
}
