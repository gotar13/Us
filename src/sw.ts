import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

interface PushMessagePayload {
  title?: string
  body?: string
  url?: string
  tag?: string
  icon?: string
}

interface SWExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void
}

interface SWPushEvent extends SWExtendableEvent {
  data: {
    json(): unknown
    text(): string
  } | null
}

interface SWNotificationEvent extends SWExtendableEvent {
  notification: Notification
}

interface SWWindowClient {
  url: string
  focused: boolean
  focus(): Promise<SWWindowClient>
  navigate?(url: string): Promise<SWWindowClient | null>
}

interface SWClients {
  matchAll(options?: { type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean }): Promise<SWWindowClient[]>
  openWindow(url: string): Promise<SWWindowClient | null>
}

interface SWGlobalScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
  location: Location
  registration: ServiceWorkerRegistration
  clients: SWClients
  skipWaiting(): Promise<void>
  addEventListener(type: 'push', listener: (event: SWPushEvent) => void): void
  addEventListener(type: 'notificationclick', listener: (event: SWNotificationEvent) => void): void
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
}

const sw = self as unknown as SWGlobalScope

void sw.skipWaiting()
clientsClaim()

cleanupOutdatedCaches()
precacheAndRoute((self as unknown as SWGlobalScope).__WB_MANIFEST)

// SPA offline fallback (never intercept /api/* or /_vercel/*)
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /^\/_vercel\//],
  }),
)

sw.addEventListener('push', (event) => {
  let payload: PushMessagePayload = {}
  if (event.data) {
    try {
      payload = event.data.json() as PushMessagePayload
    } catch {
      payload = { body: event.data.text() }
    }
  }

  const title = payload.title || 'Us ♡'
  const body = payload.body || 'You have a new little moment waiting.'
  const url = payload.url || '/app/home'
  const tag = payload.tag || 'us-notification'
  const icon = payload.icon || '/icons/icon-192.png'

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon,
      badge: '/icons/icon-192.png',
      tag,
      data: { url },
    }),
  )
})

sw.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const rawUrl = (event.notification.data as { url?: string } | undefined)?.url || '/app/home'
  const targetUrl = new URL(rawUrl, sw.location.origin).href

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(sw.location.origin)) {
          if (client.navigate && client.url !== targetUrl) {
            await client.navigate(targetUrl)
          }
          return client.focus()
        }
      }
      return sw.clients.openWindow(targetUrl)
    }),
  )
})
