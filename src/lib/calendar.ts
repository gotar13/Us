import type { Couple, Milestone, TimeCapsule } from './database.types'

export interface CalendarEventItem {
  uid: string
  title: string
  startIso: string
  isAllDay: boolean
  isRecurring?: boolean
  description?: string
  reminderMinutesBefore?: number
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  )
}

function formatDateYmd(dateStr: string): string {
  return dateStr.slice(0, 10).replace(/-/g, '')
}

function addOneDayYmd(dateStr: string): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number)
  const next = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1))
  return `${next.getUTCFullYear()}${pad2(next.getUTCMonth() + 1)}${pad2(next.getUTCDate())}`
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function foldIcsLine(line: string): string {
  if (line.length <= 74) return line
  const parts: string[] = []
  let remaining = line
  parts.push(remaining.slice(0, 74))
  remaining = remaining.slice(74)
  while (remaining.length > 0) {
    parts.push(` ${remaining.slice(0, 73)}`)
    remaining = remaining.slice(73)
  }
  return parts.join('\r\n')
}

export function isMidnightLocal(iso: string): boolean {
  const date = new Date(iso)
  return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0
}

export function buildIcsContent(events: CalendarEventItem[], calendarName = 'Us ♡ Shared Dates'): string {
  const dtstamp = formatUtcStamp(new Date())
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Us Couples Space//Calendar Sync//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ]

  for (const event of events) {
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${escapeIcsText(event.uid)}@us-couples-pwa`)
    lines.push(`DTSTAMP:${dtstamp}`)

    if (event.isAllDay) {
      const ymd = event.startIso.length === 10
        ? event.startIso
        : (() => {
            const d = new Date(event.startIso)
            return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
          })()
      lines.push(`DTSTART;VALUE=DATE:${formatDateYmd(ymd)}`)
      lines.push(`DTEND;VALUE=DATE:${addOneDayYmd(ymd)}`)
    } else {
      const start = new Date(event.startIso)
      const end = new Date(start.getTime() + 60 * 60 * 1000)
      lines.push(`DTSTART:${formatUtcStamp(start)}`)
      lines.push(`DTEND:${formatUtcStamp(end)}`)
    }

    if (event.isRecurring) {
      lines.push('RRULE:FREQ=YEARLY')
    }

    lines.push(`SUMMARY:${escapeIcsText(event.title)}`)
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`)
    }

    const triggerMinutes = event.reminderMinutesBefore ?? (event.isAllDay ? 1440 : 60)
    lines.push('BEGIN:VALARM')
    lines.push(`TRIGGER:-PT${triggerMinutes}M`)
    lines.push('ACTION:DISPLAY')
    lines.push(`DESCRIPTION:${escapeIcsText(event.title)}`)
    lines.push('END:VALARM')

    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}

export function buildGoogleCalendarUrl(event: CalendarEventItem): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
  })

  if (event.isAllDay) {
    const ymd = event.startIso.length === 10
      ? event.startIso
      : (() => {
          const d = new Date(event.startIso)
          return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
        })()
    params.set('dates', `${formatDateYmd(ymd)}/${addOneDayYmd(ymd)}`)
  } else {
    const start = new Date(event.startIso)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    params.set('dates', `${formatUtcStamp(start)}/${formatUtcStamp(end)}`)
  }

  if (event.description) {
    params.set('details', event.description)
  }

  if (event.isRecurring) {
    params.set('recur', 'RRULE:FREQ=YEARLY')
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function downloadIcsFile(events: CalendarEventItem[], filename = 'us-shared-dates.ics'): void {
  const ics = buildIcsContent(events)
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function makeAnniversaryEvent(couple: Couple): CalendarEventItem | null {
  if (!couple.anniversary_date) return null
  return {
    uid: `anniversary-${couple.id}`,
    title: 'Our Anniversary ♡',
    startIso: couple.anniversary_date,
    isAllDay: true,
    isRecurring: true,
    description: 'Celebrating another year of our story together (from Us).',
    reminderMinutesBefore: 1440,
  }
}

export function makeReunionEvent(couple: Couple): CalendarEventItem | null {
  if (!couple.next_reunion_at) return null
  return {
    uid: `reunion-${couple.id}`,
    title: 'Next Hello ♡ (Reunion)',
    startIso: couple.next_reunion_at,
    isAllDay: false,
    isRecurring: false,
    description: 'Finally in the same room again (from Us).',
    reminderMinutesBefore: 120,
  }
}

export function makeMilestoneEvent(milestone: Milestone): CalendarEventItem {
  const allDay = isMidnightLocal(milestone.target_date)
  return {
    uid: `milestone-${milestone.id}`,
    title: milestone.title,
    startIso: milestone.target_date,
    isAllDay: allDay,
    isRecurring: milestone.is_recurring,
    description: milestone.note
      ? `${milestone.note}\n\nSaved in Us.`
      : `Saved in Us (${milestone.category}).`,
    reminderMinutesBefore: allDay ? 1440 : 60,
  }
}

export function makeCapsuleUnlockEvent(capsule: TimeCapsule): CalendarEventItem {
  return {
    uid: `capsule-${capsule.id}`,
    title: `Open time capsule: ${capsule.title}`,
    startIso: capsule.unlock_at,
    isAllDay: false,
    isRecurring: false,
    description: 'A sealed letter in Us is ready to open today ♡',
    reminderMinutesBefore: 30,
  }
}

export function buildCoupleCalendarEvents({
  couple,
  milestones,
  capsules,
}: {
  couple: Couple
  milestones: Milestone[]
  capsules: TimeCapsule[]
}): CalendarEventItem[] {
  const events: CalendarEventItem[] = []
  const anniversary = makeAnniversaryEvent(couple)
  if (anniversary) events.push(anniversary)
  const reunion = makeReunionEvent(couple)
  if (reunion) events.push(reunion)
  for (const milestone of milestones) {
    events.push(makeMilestoneEvent(milestone))
  }
  for (const capsule of capsules) {
    events.push(makeCapsuleUnlockEvent(capsule))
  }
  return events
}

export function getCalendarFeedUrls(token: string): {
  httpsUrl: string
  webcalUrl: string
  googleSubscribeUrl: string
  isLocalhost: boolean
} {
  const origin = window.location.origin
  const httpsUrl = `${origin}/api/calendar?token=${encodeURIComponent(token)}`
  const webcalUrl = httpsUrl.replace(/^https?:\/\//i, 'webcal://')
  const googleSubscribeUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  return { httpsUrl, webcalUrl, googleSubscribeUrl, isLocalhost }
}
