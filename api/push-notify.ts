import webpush, { type WebPushError } from 'web-push'

interface VercelRequestLike {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  body?: unknown
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike
  setHeader: (name: string, value: string) => void
  json: (body: unknown) => void
  send: (body: string) => void
}

interface ProfileRow {
  id: string
  display_name: string
  couple_id: string | null
  timezone: string
  quiet_hours_start: string | null
  quiet_hours_end: string | null
}

interface SubscriptionRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

interface NotifyRequestBody {
  mode?: 'partner' | 'request_receiver' | 'self'
  recipientId?: string
  title?: string
  body?: string
  url?: string
  tag?: string
}

function getHeader(req: VercelRequestLike, name: string): string | undefined {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()]
  return Array.isArray(raw) ? raw[0] : raw
}

function parseMinutes(timeStr: string | null): number | null {
  if (!timeStr) return null
  const [h, m] = timeStr.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return null
  return h * 60 + m
}

function isInQuietHours(profile: Pick<ProfileRow, 'timezone' | 'quiet_hours_start' | 'quiet_hours_end'>): boolean {
  const startMins = parseMinutes(profile.quiet_hours_start)
  const endMins = parseMinutes(profile.quiet_hours_end)
  if (startMins === null || endMins === null || startMins === endMins) return false

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: profile.timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date())

    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
    const nowMins = (hour % 24) * 60 + minute

    if (startMins < endMins) {
      return nowMins >= startMins && nowMins < endMins
    }
    // Overnight window, e.g. 22:30 -> 07:00
    return nowMins >= startMins || nowMins < endMins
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
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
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

  if (!supabaseUrl || !anonKey || !serviceKey || !vapidPublicKey || !vapidPrivateKey) {
    res.status(503).json({
      error: 'Push notifications are not configured on the server yet.',
      missingConfig: true,
    })
    return
  }

  const authHeader = getHeader(req, 'authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
  if (!token) {
    res.status(401).json({ error: 'Missing authorization token' })
    return
  }

  // Verify the caller's Supabase JWT
  let userResp: Response
  try {
    userResp = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    })
  } catch (err) {
    res.status(502).json({
      error: `Could not verify session with Supabase: ${err instanceof Error ? err.message : 'request failed'}`,
    })
    return
  }

  if (!userResp.ok) {
    res.status(401).json({ error: 'Invalid session' })
    return
  }

  let callerAuth: { id?: string }
  try {
    callerAuth = (await userResp.json()) as { id?: string }
  } catch {
    res.status(502).json({ error: 'Supabase returned an invalid session response' })
    return
  }
  const callerId = callerAuth.id
  if (!callerId) {
    res.status(401).json({ error: 'User not found' })
    return
  }

  let body: NotifyRequestBody
  try {
    body = typeof req.body === 'string' ? (JSON.parse(req.body) as NotifyRequestBody) : ((req.body ?? {}) as NotifyRequestBody)
  } catch {
    res.status(400).json({ error: 'Invalid JSON body' })
    return
  }

  const mode = body.mode ?? 'partner'
  const title = (body.title ?? '').trim().slice(0, 120)
  const message = (body.body ?? '').trim().slice(0, 240)
  const url = typeof body.url === 'string' && body.url.startsWith('/') ? body.url.slice(0, 200) : '/app/home'
  const tag = typeof body.tag === 'string' ? body.tag.slice(0, 80) : 'us-update'

  if (!title || !message) {
    res.status(400).json({ error: 'Title and body are required' })
    return
  }

  try {
    const callerProfiles = await supabaseRest<ProfileRow[]>(
      supabaseUrl,
      serviceKey,
      `profiles?id=eq.${encodeURIComponent(callerId)}&select=id,display_name,couple_id,timezone,quiet_hours_start,quiet_hours_end`,
    )
    const callerProfile = callerProfiles[0]
    if (!callerProfile) {
      res.status(404).json({ error: 'Caller profile not found' })
      return
    }

    let recipient: ProfileRow | undefined

    if (mode === 'self') {
      recipient = callerProfile
    } else if (mode === 'request_receiver') {
      if (!body.recipientId || !/^[0-9a-f-]{36}$/i.test(body.recipientId)) {
        res.status(400).json({ error: 'Valid recipientId is required' })
        return
      }
      const pending = await supabaseRest<Array<{ id: string }>>(
        supabaseUrl,
        serviceKey,
        `partner_requests?sender_id=eq.${encodeURIComponent(callerId)}&receiver_id=eq.${encodeURIComponent(body.recipientId)}&status=eq.pending&select=id&limit=1`,
      )
      if (pending.length === 0) {
        res.status(403).json({ error: 'No pending partner request for that recipient' })
        return
      }
      const targets = await supabaseRest<ProfileRow[]>(
        supabaseUrl,
        serviceKey,
        `profiles?id=eq.${encodeURIComponent(body.recipientId)}&select=id,display_name,couple_id,timezone,quiet_hours_start,quiet_hours_end`,
      )
      recipient = targets[0]
    } else {
      if (!callerProfile.couple_id) {
        res.status(200).json({ sent: 0, reason: 'not_paired' })
        return
      }
      const partners = await supabaseRest<ProfileRow[]>(
        supabaseUrl,
        serviceKey,
        `profiles?couple_id=eq.${encodeURIComponent(callerProfile.couple_id)}&id=neq.${encodeURIComponent(callerId)}&select=id,display_name,couple_id,timezone,quiet_hours_start,quiet_hours_end`,
      )
      recipient = partners[0]
    }

    if (!recipient) {
      res.status(200).json({ sent: 0, reason: 'no_recipient' })
      return
    }

    if (mode !== 'self' && isInQuietHours(recipient)) {
      res.status(200).json({ sent: 0, skippedQuietHours: true })
      return
    }

    const subscriptions = await supabaseRest<SubscriptionRow[]>(
      supabaseUrl,
      serviceKey,
      `push_subscriptions?user_id=eq.${encodeURIComponent(recipient.id)}&select=id,endpoint,p256dh,auth`,
    )

    if (subscriptions.length === 0) {
      res.status(200).json({ sent: 0, reason: 'no_subscriptions' })
      return
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

    const payload = JSON.stringify({
      title,
      body: message,
      url,
      tag,
      icon: '/icons/icon-192.png',
    })

    let sent = 0
    const staleIds: string[] = []
    const deliveryErrors: string[] = []

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 60 * 60 * 12, urgency: 'high' },
          )
          sent += 1
        } catch (err) {
          const pushErr = err as WebPushError
          if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
            staleIds.push(sub.id)
          } else {
            const detail = pushErr.body?.slice(0, 200)
            deliveryErrors.push(
              pushErr.statusCode
                ? `Push service returned ${pushErr.statusCode}${detail ? `: ${detail}` : ''}`
                : err instanceof Error
                  ? err.message
                  : 'Unknown push delivery error',
            )
          }
        }
      }),
    )

    if (staleIds.length > 0) {
      const idFilter = staleIds.map((id) => encodeURIComponent(id)).join(',')
      await supabaseRest(
        supabaseUrl,
        serviceKey,
        `push_subscriptions?id=in.(${idFilter})`,
        { method: 'DELETE' },
      )
    }

    if (sent === 0 && deliveryErrors.length > 0) {
      res.status(502).json({ error: deliveryErrors[0], sent, pruned: staleIds.length })
      return
    }

    res.status(200).json({ sent, pruned: staleIds.length })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Push delivery failed' })
  }
}
