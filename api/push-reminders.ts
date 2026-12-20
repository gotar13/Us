import webpush, { type WebPushError } from 'web-push'

interface VercelRequestLike {
  method?: string
  headers?: Record<string, string | string[] | undefined>
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike
  json: (body: unknown) => void
}

interface CoupleRow {
  id: string
  anniversary_date: string | null
  next_reunion_at: string | null
}

interface ProfileRow {
  id: string
  couple_id: string | null
  timezone: string
  quiet_hours_start: string | null
  quiet_hours_end: string | null
}

interface MilestoneRow {
  id: string
  couple_id: string
  title: string
  target_date: string
  is_recurring: boolean
}

interface CapsuleRow {
  id: string
  couple_id: string
  title: string
  unlock_at: string
  opened_at: string | null
}

interface SubscriptionRow {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

function getHeader(req: VercelRequestLike, name: string): string | undefined {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()]
  return Array.isArray(raw) ? raw[0] : raw
}

function localDateYmd(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
    const m = parts.find((p) => p.type === 'month')?.value ?? '01'
    const d = parts.find((p) => p.type === 'day')?.value ?? '01'
    return `${y}-${m}-${d}`
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

function isInQuietHours(profile: ProfileRow): boolean {
  if (!profile.quiet_hours_start || !profile.quiet_hours_end) return false
  const [sh, sm] = profile.quiet_hours_start.split(':').map(Number)
  const [eh, em] = profile.quiet_hours_end.split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return false
  const start = sh * 60 + sm
  const end = eh * 60 + em
  if (start === end) return false

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: profile.timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date())
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
    const now = (h % 24) * 60 + m
    return start < end ? now >= start && now < end : now >= start || now < end
  } catch {
    return false
  }
}

async function supabaseRest<T>(
  supabaseUrl: string,
  serviceKey: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      ...(init?.headers ?? {}),
    },
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Supabase REST error (${response.status}): ${text}`)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const auth = getHeader(req, 'authorization')
    if (auth !== `Bearer ${cronSecret}`) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const cleanKey = (v: string | undefined) =>
    (v ?? '')
      .trim()
      .replace(/^['"`]+|['"`]+$/g, '')
      .replace(/\s+/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '')
  const vapidPublicKey = cleanKey(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY)
  const vapidPrivateKey = cleanKey(process.env.VAPID_PRIVATE_KEY)
  const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:hello@us-couples.app'

  if (!supabaseUrl || !serviceKey || !vapidPublicKey || !vapidPrivateKey) {
    res.status(503).json({ error: 'Push reminder environment variables are not configured' })
    return
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

    const [couples, profiles, milestones, capsules, subscriptions, existingLogs] = await Promise.all([
      supabaseRest<CoupleRow[]>(supabaseUrl, serviceKey, 'couples?select=id,anniversary_date,next_reunion_at'),
      supabaseRest<ProfileRow[]>(supabaseUrl, serviceKey, 'profiles?couple_id=not.is.null&select=id,couple_id,timezone,quiet_hours_start,quiet_hours_end'),
      supabaseRest<MilestoneRow[]>(supabaseUrl, serviceKey, 'milestones?select=id,couple_id,title,target_date,is_recurring'),
      supabaseRest<CapsuleRow[]>(supabaseUrl, serviceKey, 'time_capsules?opened_at=is.null&select=id,couple_id,title,unlock_at,opened_at'),
      supabaseRest<SubscriptionRow[]>(supabaseUrl, serviceKey, 'push_subscriptions?select=id,user_id,endpoint,p256dh,auth'),
      supabaseRest<Array<{ reminder_key: string }>>(supabaseUrl, serviceKey, 'push_reminder_logs?select=reminder_key'),
    ])

    const sentKeys = new Set(existingLogs.map((l) => l.reminder_key))
    const subsByUser = new Map<string, SubscriptionRow[]>()
    for (const sub of subscriptions) {
      const list = subsByUser.get(sub.user_id) ?? []
      list.push(sub)
      subsByUser.set(sub.user_id, list)
    }

    const membersByCouple = new Map<string, ProfileRow[]>()
    for (const p of profiles) {
      if (!p.couple_id) continue
      const list = membersByCouple.get(p.couple_id) ?? []
      list.push(p)
      membersByCouple.set(p.couple_id, list)
    }

    const now = new Date()
    const staleIds: string[] = []
    const newlyLoggedKeys: string[] = []
    let sentCount = 0

    async function notifyMemberOnce(
      reminderKey: string,
      member: ProfileRow,
      payload: { title: string; body: string; url: string; tag: string },
    ) {
      if (sentKeys.has(reminderKey)) return
      if (isInQuietHours(member)) return
      const subs = subsByUser.get(member.id) ?? []
      if (subs.length === 0) return

      let delivered = false
      const bodyStr = JSON.stringify({ ...payload, icon: '/icons/icon-192.png' })
      await Promise.all(
        subs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              bodyStr,
              { TTL: 60 * 60 * 12, urgency: 'normal' },
            )
            delivered = true
            sentCount += 1
          } catch (err) {
            const pushErr = err as WebPushError
            if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
              staleIds.push(sub.id)
            }
          }
        }),
      )

      if (delivered) {
        sentKeys.add(reminderKey)
        newlyLoggedKeys.push(reminderKey)
      }
    }

    // 1. Unlocked time capsules
    for (const capsule of capsules) {
      if (new Date(capsule.unlock_at).getTime() > now.getTime()) continue
      const members = membersByCouple.get(capsule.couple_id) ?? []
      for (const member of members) {
        await notifyMemberOnce(`capsule:${capsule.id}:${member.id}`, member, {
          title: 'A time capsule is ready to open ♡',
          body: `“${capsule.title}” is unlocked — tap to break the seal.`,
          url: '/app/memories?tab=vault',
          tag: `capsule-${capsule.id}`,
        })
      }
    }

    // 2. Anniversary day & Next Hello day
    for (const couple of couples) {
      const members = membersByCouple.get(couple.id) ?? []
      for (const member of members) {
        const today = localDateYmd(now, member.timezone)

        if (couple.anniversary_date && couple.anniversary_date.slice(5, 10) === today.slice(5, 10)) {
          await notifyMemberOnce(`anniversary:${couple.id}:${today.slice(0, 4)}:${member.id}`, member, {
            title: 'Happy Anniversary ♡',
            body: 'Celebrating another year of your story together.',
            url: '/app/memories?tab=countdowns',
            tag: `anniversary-${couple.id}`,
          })
        }

        if (couple.next_reunion_at) {
          const reunionDay = localDateYmd(new Date(couple.next_reunion_at), member.timezone)
          if (reunionDay === today) {
            await notifyMemberOnce(`reunion:${couple.id}:${today}:${member.id}`, member, {
              title: 'Today is reunion day! ♡',
              body: 'Your next hello has finally arrived.',
              url: '/app/memories?tab=countdowns',
              tag: `reunion-${couple.id}`,
            })
          }
        }
      }
    }

    // 3. Milestones occurring today
    for (const milestone of milestones) {
      const members = membersByCouple.get(milestone.couple_id) ?? []
      for (const member of members) {
        const today = localDateYmd(now, member.timezone)
        const targetDay = localDateYmd(new Date(milestone.target_date), member.timezone)
        const matchesToday = milestone.is_recurring
          ? targetDay.slice(5, 10) === today.slice(5, 10)
          : targetDay === today
        if (matchesToday) {
          await notifyMemberOnce(`milestone:${milestone.id}:${today}:${member.id}`, member, {
            title: `${milestone.title} ♡`,
            body: 'One of your favorite dates is here today.',
            url: '/app/memories?tab=countdowns',
            tag: `milestone-${milestone.id}`,
          })
        }
      }
    }

    if (newlyLoggedKeys.length > 0) {
      await supabaseRest(supabaseUrl, serviceKey, 'push_reminder_logs', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates' },
        body: JSON.stringify(newlyLoggedKeys.map((reminder_key) => ({ reminder_key }))),
      })
    }

    if (staleIds.length > 0) {
      const idFilter = staleIds.map((id) => encodeURIComponent(id)).join(',')
      await supabaseRest(supabaseUrl, serviceKey, `push_subscriptions?id=in.(${idFilter})`, {
        method: 'DELETE',
      })
    }

    res.status(200).json({ sent: sentCount, logged: newlyLoggedKeys.length, pruned: staleIds.length })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Push reminders failed' })
  }
}
