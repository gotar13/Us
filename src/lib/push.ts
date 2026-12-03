import { getSupabaseClient, isSupabaseConfigured } from './supabase'

const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim()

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
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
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
  const existing = await navigator.serviceWorker.getRegistration()
  if (existing) {
    return navigator.serviceWorker.ready
  }
  throw new Error('App service worker is still starting up. Refresh the page and try again.')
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

  const registration = await getReadyRegistration()
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!subscription.endpoint || !p256dh || !auth) {
    throw new Error('Could not read push encryption keys from this browser.')
  }

  const { error } = await getSupabaseClient()
    .from('push_subscriptions')
    .upsert(
      {
        user_id: userId,
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        device_label: detectDeviceLabel(),
      },
      { onConflict: 'endpoint' },
    )

  if (error) throw error
  return subscription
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
