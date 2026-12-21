import { Link, Navigate } from 'react-router-dom'
import { HeartHandshake, UserRound } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { InviteCodeCard } from './InviteCodeCard'
import { PendingRequests } from './PendingRequests'
import { UsernameSearch } from './UsernameSearch'

export function PartnerLobby() {
  const { profile } = useAuth()
  const couple = useCouple()

  if (profile?.couple_id && couple.data?.partner) return <Navigate replace to="/app/home" />

  return (
    <main className="min-h-dvh bg-app px-4 py-[max(env(safe-area-inset-top),1.5rem)]">
      <div className="mx-auto w-full max-w-xl space-y-4">
        <header className="pb-2">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-sage/15 text-sage">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <Link
              className="inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-2 text-xs font-semibold text-ink shadow-sm ring-1 ring-black/6 transition hover:bg-black/[0.03] dark:text-warm-100 dark:ring-white/10 dark:hover:bg-white/10"
              to="/app/us"
            >
              <UserRound className="h-3.5 w-3.5 text-accent" /> My profile
            </Link>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Your shared space</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink dark:text-warm-100">Choose your person.</h1>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted">Invite someone special or find them by username. Your space stays just between the two of you.</p>
        </header>
        {profile?.couple_id && !couple.data?.partner && (
          <Card className="border-sage/20 bg-sage/10">
            <p className="font-semibold text-ink dark:text-warm-100">Your space is ready when they are.</p>
            <p className="mt-1 text-sm text-muted">Share your invite code, or wait for your partner to accept your request. This screen will update when you connect.</p>
          </Card>
        )}
        <InviteCodeCard />
        <UsernameSearch />
        <PendingRequests />
      </div>
    </main>
  )
}
