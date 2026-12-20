import { getSupabaseClient, isSupabaseConfigured } from './supabase'

/**
 * Normalizes a VAPID public key pasted into an env var: strips surrounding quotes,
 * whitespace/newlines, converts standard base64 to base64url, and drops padding.
 */
export function sanitizeVapidKey(raw: string | undefined): string {
  if (!raw) return ''
  return raw
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\s+/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

const vapidPublicKey = sanitizeVapidKey(import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)

export const isPushConfigured = Boolean(vapidPublicKey)

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function isIosBrowserWithoutPwa(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  return isIos && !isStandalone
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  let rawData: string
  try {
    rawData = window.atob(base64)
  } catch {
    throw new Error(
      'VITE_VAPID_PUBLIC_KEY is not valid base64url. Re-copy the PUBLIC key from `npx web-push generate-vapid-keys` into Vercel (no quotes), then redeploy.',
    )
  }
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

/** A valid VAPID public key is an uncompressed P-256 point: 65 bytes starting with 0x04. */
function getValidatedApplicationServerKey(): Uint8Array<ArrayBuffer> {
  const bytes = urlBase64ToUint8Array(vapidPublicKey)
  if (bytes.length !== 65 || bytes[0] !== 0x04) {
    throw new Error(
      `VITE_VAPID_PUBLIC_KEY looks wrong (decoded ${bytes.length} bytes, expected 65). ` +
        'Make sure you used the PUBLIC key (starts with "B", ~87 chars) — not the private key — then redeploy on Vercel.',
    )
  }
  return bytes
}

function keysMatch(existing: ArrayBuffer | null | undefined, expected: Uint8Array): boolean {
  if (!existing) return false
  const a = new Uint8Array(existing)
  if (a.length !== expected.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== expected[i]) return false
  }
  return true
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        window.clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

function describePushError(err: unknown): Error {
  const name = err instanceof DOMException || err instanceof Error ? err.name : ''
  const message = err instanceof Error ? err.message : String(err)
  if (name === 'NotAllowedError') {
    return new Error('Notifications are blocked for Us. Allow them in your browser/site settings (or iOS Settings → Notifications → Us) and try again.')
  }
  if (name === 'InvalidAccessError' || /applicationServerKey|invalid key/i.test(message)) {
    return new Error('The browser rejected the VAPID public key. Re-copy the PUBLIC key into VITE_VAPID_PUBLIC_KEY on Vercel and redeploy.')
  }
  if (name === 'AbortError' || /push service/i.test(message)) {
    return new Error(
      `The push service refused registration (${message}). On desktop Chrome/Edge check that a VPN/ad-blocker isn't blocking push, and that the VAPID public key is correct.`,
    )
  }
  return new Error(`Push registration failed: ${name ? `${name} — ` : ''}${message}`)
}

function detectDeviceLabel(): string {
  const ua = navigator.userAgent
  const os = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : 'Device'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser'
  return `${os} • ${browser}`
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.')
  }
  let existing = await navigator.serviceWorker.getRegistration('/')

  // registerSW.js waits for window 'load'; on a fresh Home Screen launch the user may tap first.
  if (!existing && import.meta.env.PROD) {
    try {
      existing = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    } catch (err) {
      throw new Error(
        `Could not register the app service worker (/sw.js): ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  if (!existing) {
    throw new Error('App service worker is still starting up. Refresh the page and try again.')
  }

  return withTimeout(
    navigator.serviceWorker.ready,
    15000,
    'The app service worker never became active. Close and reopen Us, then try again.',
  )
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return null
    return await registration.pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function subscribeToPush(userId: string): Promise<PushSubscription> {
  if (!isPushSupported()) {
    if (isIosBrowserWithoutPwa()) {
      throw new Error('On iPhone/iPad, tap Share → Add to Home Screen and open Us from your Home Screen to enable push notifications.')
    }
    throw new Error('Push notifications are not supported in this browser.')
  }
  if (!vapidPublicKey) {
    throw new Error('Push notifications need VITE_VAPID_PUBLIC_KEY configured. See SETUP.md.')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Notification permission was denied. Allow notifications in your browser or device settings.')
  }

  // Validate before touching the push service so misconfigured keys give a clear message
  const applicationServerKey = getValidatedApplicationServerKey()
  const registration = await getReadyRegistration()

  let subscription: PushSubscription | null
  try {
    subscription = await registration.pushManager.getSubscription()

    // A subscription created with an older VAPID key can never receive pushes from the new key
    if (subscription && !keysMatch(subscription.options.applicationServerKey, applicationServerKey)) {
      await subscription.unsubscribe().catch(() => false)
      subscription = null
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      })
    }
  } catch (err) {
    throw describePushError(err)
  }

  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!subscription.endpoint || !p256dh || !auth) {
    throw new Error('Could not read push encryption keys from this browser.')
  }

  await saveSubscriptionRow(userId, subscription.endpoint, p256dh, auth)
  return subscription
}

/**
 * Persists the subscription without using UPSERT: `ON CONFLICT DO UPDATE` needs UPDATE
 * permission on every column (incl. user_id/endpoint), but 006 only grants UPDATE on
 * (p256dh, auth, device_label). So: insert, and on duplicate endpoint update just the keys.
 */
async function saveSubscriptionRow(
  userId: string,
  endpoint: string,
  p256dh: string,
  auth: string,
): Promise<void> {
  const supabase = getSupabaseClient()
  const deviceLabel = detectDeviceLabel()

  const { error: insertError } = await supabase.from('push_subscriptions').insert({
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    device_label: deviceLabel,
  })
  if (!insertError) return

  if (insertError.code !== '23505') {
    if (
      insertError.code === '42P01' ||
      (/push_subscriptions/.test(insertError.message) && /does not exist/.test(insertError.message))
    ) {
      throw new Error('The push_subscriptions table is missing. Run supabase/migrations/006_push_notifications.sql in Supabase.')
    }
    throw new Error(`Could not save this device for notifications: ${insertError.message}`)
  }

  // Endpoint already registered — refresh keys if it's ours (RLS limits the update to our own rows)
  const { data: updated, error: updateError } = await supabase
    .from('push_subscriptions')
    .update({ p256dh, auth, device_label: deviceLabel })
    .eq('endpoint', endpoint)
    .eq('user_id', userId)
    .select('id')
  if (updateError) {
    throw new Error(`Could not refresh this device's notification keys: ${updateError.message}`)
  }
  if (updated && updated.length > 0) return

  // The endpoint belongs to another account previously signed in on this device
  throw new Error(
    'This browser is still registered for notifications under another Us account. Tap "Turn off" / unsubscribe there first, or clear site data for Us and try again.',
  )
}

export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getCurrentPushSubscription()
  if (!subscription) return

  if (isSupabaseConfigured) {
    await getSupabaseClient()
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', subscription.endpoint)
  }

  await subscription.unsubscribe()
}

export interface PushNotificationRequest {
  title: string
  body: string
  url?: string
  tag?: string
  mode?: 'partner' | 'request_receiver' | 'self'
  recipientId?: string
}

export async function sendPushNotification(request: PushNotificationRequest): Promise<{
  sent: number
  skippedQuietHours?: boolean
}> {
  if (!isSupabaseConfigured) return { sent: 0 }
  const { data } = await getSupabaseClient().auth.getSession()
  const accessToken = data.session?.access_token
  if (!accessToken) return { sent: 0 }

  const response = await fetch('/api/push-notify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(payload.error || `Push delivery failed (${response.status})`)
  }

  return (await response.json()) as { sent: number; skippedQuietHours?: boolean }
}

export function notifyPartnerPush(request: PushNotificationRequest): void {
  void sendPushNotification(request).catch(() => {
    // Non-blocking: UI actions should always succeed even if push delivery is offline or unconfigured
  })
}
