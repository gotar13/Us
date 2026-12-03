import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, BellOff, BellRing, Send, Smartphone } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import {
  getCurrentPushSubscription,
  isIosBrowserWithoutPwa,
  isPushConfigured,
  isPushSupported,
  sendPushNotification,
  subscribeToPush,
  unsubscribeFromPush,
} from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'

export function PushNotificationCard() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const [isSubscribedHere, setIsSubscribedHere] = useState(false)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)

  const supported = isPushSupported()
  const iosNeedsHomeScreen = isIosBrowserWithoutPwa()

  const devicesQuery = useQuery({
    queryKey: ['push_subscriptions', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user?.id) return []
      const { data, error } = await getSupabaseClient()
        .from('push_subscriptions')
        .select('id, device_label, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
      if (error) return []
      return data
    },
  })

  useEffect(() => {
    let active = true
    void (async () => {
      const sub = await getCurrentPushSubscription()
      if (active) {
        setIsSubscribedHere(Boolean(sub))
        setChecking(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  async function enableNotifications() {
    if (!user) return
    setBusy(true)
    try {
      await subscribeToPush(user.id)
      setIsSubscribedHere(true)
      await queryClient.invalidateQueries({ queryKey: ['push_subscriptions', user.id] })
      showToast('Push notifications enabled on this device ♡')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not enable push notifications.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function disableNotifications() {
    if (!user) return
    setBusy(true)
    try {
      await unsubscribeFromPush()
      setIsSubscribedHere(false)
      await queryClient.invalidateQueries({ queryKey: ['push_subscriptions', user.id] })
      showToast('Push notifications turned off for this device.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not disable notifications.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function sendTest() {
    setTesting(true)
    try {
      const result = await sendPushNotification({
        mode: 'self',
        title: 'Us ♡ Push is working!',
        body: 'You’ll get a gentle nudge for pings, Polaroids, dates, map pins, jokes, and time capsules.',
        url: '/app/home',
        tag: 'us-test',
      })
      if (result.sent > 0) {
        showToast('Test notification sent!')
      } else {
        showToast('No active device subscriptions found — try toggling notifications off and on.', 'error')
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send test notification.', 'error')
    } finally {
      setTesting(false)
    }
  }

  const deviceCount = devicesQuery.data?.length ?? 0

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
              isSubscribedHere ? 'bg-sage/15 text-sage' : 'bg-rose/20 text-terracotta'
            }`}
          >
            {isSubscribedHere ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
              Push notifications
            </h2>
            <p className="text-sm text-muted">
              Pings, Polaroids, dates, map pins, jokes & time capsules — always respecting your Quiet Hours.
            </p>
          </div>
        </div>
      </div>

      {iosNeedsHomeScreen && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 p-3.5 text-xs leading-5 text-amber-900 dark:text-amber-200">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            On iPhone & iPad, tap <strong>Share → Add to Home Screen</strong> and open Us from your Home Screen to receive push notifications.
          </span>
        </div>
      )}

      {!isPushConfigured && (
        <div className="break-words rounded-2xl bg-black/[0.03] p-3.5 text-xs leading-5 text-muted dark:bg-white/5">
          Add <code className="break-all rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">VITE_VAPID_PUBLIC_KEY</code> (plus server VAPID keys in Vercel) and run <code className="break-all rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">006_push_notifications.sql</code> to activate live push delivery. See <code className="rounded bg-black/5 px-1 py-0.5 dark:bg-white/10">SETUP.md</code>.
        </div>
      )}

      {deviceCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span className="font-medium text-ink dark:text-warm-100">Connected devices:</span>
          {devicesQuery.data?.map((device) => (
            <span
              className="rounded-full bg-sage/15 px-2.5 py-0.5 font-medium text-sage"
              key={device.id}
            >
              {device.device_label || 'Device'}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {isSubscribedHere ? (
          <>
            <Button
              busy={testing}
              className="flex-1"
              onClick={() => void sendTest()}
              type="button"
              variant="secondary"
            >
              <Send className="h-4 w-4" /> Send test
            </Button>
            <Button
              busy={busy}
              onClick={() => void disableNotifications()}
              type="button"
              variant="ghost"
            >
              <BellOff className="h-4 w-4" /> Turn off
            </Button>
          </>
        ) : (
          <Button
            busy={busy || checking}
            className="w-full"
            disabled={!supported && !iosNeedsHomeScreen}
            onClick={() => void enableNotifications()}
            type="button"
          >
            <BellRing className="h-4 w-4" />
            {supported ? 'Enable push notifications on this device' : 'Not supported in this browser'}
          </Button>
        )}
      </div>
    </Card>
  )
}
