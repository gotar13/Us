interface VercelRequestLike {
  method?: string
  query?: Record<string, string | string[] | undefined>
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike
  setHeader: (name: string, value: string) => void
  send: (body: string) => void
}

interface FeedMilestone {
  id: string
  title: string
  target_date: string
  kind: string
  category: string
  note: string | null
  is_recurring: boolean
}

interface FeedCapsule {
  id: string
  title: string
  unlock_at: string
}

interface CalendarFeedPayload {
  couple_id: string
  anniversary_date: string | null
  next_reunion_at: string | null
  milestones: FeedMilestone[]
  capsules: FeedCapsule[]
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

function appendEvent(
  lines: string[],
  dtstamp: string,
  event: {
    uid: string
    title: string
    startIso: string
    isAllDay: boolean
    isRecurring?: boolean
    description?: string
    reminderMinutesBefore?: number
  },
): void {
  lines.push('BEGIN:VEVENT')
  lines.push(`UID:${escapeIcsText(event.uid)}@us-couples-pwa`)
  lines.push(`DTSTAMP:${dtstamp}`)

  if (event.isAllDay) {
    const ymd = event.startIso.slice(0, 10)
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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method not allowed')
    return
  }

  const rawToken = req.query?.token
  const token = Array.isArray(rawToken) ? rawToken[0] : rawToken
  if (!token || !/^[a-f0-9]{48}$/.test(token)) {
    res.status(400).send('Invalid calendar token')
    return
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) {
    res.status(500).send('Calendar sync is not configured on the server')
    return
  }

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/get_calendar_feed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ feed_token: token }),
    })

    if (!response.ok) {
      res.status(502).send('Unable to fetch calendar feed')
      return
    }

    const payload = (await response.json()) as CalendarFeedPayload | null
    if (!payload || !payload.couple_id) {
      res.status(404).send('Calendar feed not found')
      return
    }

    const dtstamp = formatUtcStamp(new Date())
    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Us Couples Space//Calendar Sync//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Us ♡ Shared Dates',
      'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
      'X-PUBLISHED-TTL:PT1H',
    ]

    if (payload.anniversary_date) {
      appendEvent(lines, dtstamp, {
        uid: `anniversary-${payload.couple_id}`,
        title: 'Our Anniversary ♡',
        startIso: payload.anniversary_date,
        isAllDay: true,
        isRecurring: true,
        description: 'Celebrating another year of our story together (from Us).',
        reminderMinutesBefore: 1440,
      })
    }

    if (payload.next_reunion_at) {
      appendEvent(lines, dtstamp, {
        uid: `reunion-${payload.couple_id}`,
        title: 'Next Hello ♡ (Reunion)',
        startIso: payload.next_reunion_at,
        isAllDay: false,
        description: 'Finally in the same room again (from Us).',
        reminderMinutesBefore: 120,
      })
    }

    for (const milestone of payload.milestones ?? []) {
      const target = new Date(milestone.target_date)
      const isAllDay = target.getUTCHours() === 0 && target.getUTCMinutes() === 0
      appendEvent(lines, dtstamp, {
        uid: `milestone-${milestone.id}`,
        title: milestone.title,
        startIso: milestone.target_date,
        isAllDay,
        isRecurring: milestone.is_recurring,
        description: milestone.note
          ? `${milestone.note}\n\nSaved in Us.`
          : `Saved in Us (${milestone.category}).`,
        reminderMinutesBefore: isAllDay ? 1440 : 60,
      })
    }

    for (const capsule of payload.capsules ?? []) {
      appendEvent(lines, dtstamp, {
        uid: `capsule-${capsule.id}`,
        title: `Open time capsule: ${capsule.title}`,
        startIso: capsule.unlock_at,
        isAllDay: false,
        description: 'A sealed letter in Us is ready to open today ♡',
        reminderMinutesBefore: 30,
      })
    }

    lines.push('END:VCALENDAR')
    const ics = `${lines.map(foldIcsLine).join('\r\n')}\r\n`

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition', 'inline; filename="us-shared-dates.ics"')
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.status(200).send(ics)
  } catch {
    res.status(500).send('Calendar feed error')
  }
}
