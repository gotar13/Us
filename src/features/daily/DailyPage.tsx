import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { Clock3, Heart, MapPin, Sparkles } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { useRealtime } from '../../hooks/useRealtime'
import { useToast } from '../../components/ui/Toast'
import { getSupabaseClient } from '../../lib/supabase'

export function DailyPage() {
  const { user, profile } = useAuth()
  const couple = useCouple()
  const { showToast } = useToast()
  const [sending, setSending] = useState(false)
  const [heartId, setHeartId] = useState(0)
  const partner = couple.data?.partner
  const coupleId = couple.data?.couple.id

  const onPing = useCallback((change: { new: Record<string, unknown> }) => {
    const senderId = change.new.sender_id
    if (typeof senderId === 'string' && senderId !== user?.id) {
      setHeartId((id) => id + 1)
    }
  }, [user?.id])

  useRealtime('pings', Boolean(coupleId), onPing, coupleId ? `couple_id=eq.${coupleId}` : undefined)

  async function sendPing() {
    if (!user || !coupleId) return
    setSending(true)
    try {
      const { error } = await getSupabaseClient().from('pings').insert({
        couple_id: coupleId,
        sender_id: user.id,
        type: 'thinking_of_you',
      })
      if (error) throw error
      showToast(`A little love is on its way to ${partner?.display_name || 'your person'}.`)
    } catch (pingError) {
      showToast(pingError instanceof Error ? pingError.message : 'Your ping could not be sent.', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="relative space-y-4">
      {heartId > 0 && (
        <motion.div
          key={heartId}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.7, 1.15, 1, 0.9], y: [24, -12, -42, -80] }}
          aria-label="Your partner sent you a thinking-of-you ping"
          className="pointer-events-none fixed inset-x-0 top-[38%] z-40 mx-auto grid w-fit place-items-center text-rose drop-shadow-lg"
          initial={{ opacity: 0 }}
          role="status"
          transition={{ duration: 2.4, ease: 'easeOut' }}
        >
          <Heart className="h-20 w-20 fill-current" />
          <span className="mt-2 rounded-full bg-card px-4 py-2 text-sm font-semibold text-ink shadow-cozy">Thinking of you ♡</span>
        </motion.div>
      )}

      <Card className="overflow-hidden border-0 bg-gradient-to-br from-rose/20 via-card to-sage/15">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Sparkles className="h-4 w-4" /> Today’s little moment</p>
            <h2 className="mt-3 font-display text-2xl font-semibold leading-tight text-ink dark:text-warm-100">Distance can’t stop a little love.</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Send a small reminder that your person is on your mind.</p>
          </div>
          <Heart className="mt-1 h-7 w-7 shrink-0 fill-rose/50 text-terracotta" />
        </div>
        <Button busy={sending} className="mt-5 w-full sm:w-auto" onClick={() => void sendPing()} type="button">
          <Heart className="h-4 w-4 fill-current" /> Thinking of You
        </Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100"><Clock3 className="h-4 w-4 text-sage" /> Your person’s time</div>
          <p className="mt-3 font-display text-2xl font-semibold text-ink dark:text-warm-100">
            {partner ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: partner.timezone }).format(new Date()) : '—'}
          </p>
          <p className="mt-1 text-sm text-muted">{partner?.timezone ?? 'Connect with your partner to see their local time.'}</p>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-warm-100"><MapPin className="h-4 w-4 text-terracotta" /> A little closer</div>
          <p className="mt-3 font-display text-2xl font-semibold text-ink dark:text-warm-100">{profile?.city || 'Two places, one space'}</p>
          <p className="mt-1 text-sm text-muted">{partner?.city ? `And ${partner.display_name} in ${partner.city}` : 'Add your city in Us → Settings.'}</p>
        </Card>
      </div>

      <Card>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Coming up</p>
        <h2 className="mt-2 font-display text-xl font-semibold text-ink dark:text-warm-100">Your daily rituals, together.</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Mood check-ins, gentle reminders, and shared little moments will find a home here soon.</p>
      </Card>
    </div>
  )
}
