import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowLeft,
  BellRing,
  HelpCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../components/ui/Toast'
import type { GameSession, GameSessionStatus, Json } from '../../../lib/database.types'
import { notifyPartnerPush } from '../../../lib/push'
import { getSupabaseClient } from '../../../lib/supabase'
import { triggerGentleHaptic } from '../useGames'
import { isMyActionNeeded, type LittleGameMeta } from './registry'

export interface CommitMoveInput {
  nextState: Record<string, Json>
  nextTurnUserId: string | null
  status?: GameSessionStatus
  winnerUserId?: string | null
  pushBody?: string
  silentPush?: boolean
}

interface GameShellProps {
  meta: LittleGameMeta
  session: GameSession
  userId: string
  partnerId: string
  myName: string
  partnerName: string
  children: (helpers: {
    myTurn: boolean
    busy: boolean
    commitMove: (input: CommitMoveInput) => Promise<void>
  }) => ReactNode
}

export function GameShell({
  meta,
  session,
  userId,
  partnerId,
  myName,
  partnerName,
  children,
}: GameShellProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [busy, setBusy] = useState(false)
  const [nudging, setNudging] = useState(false)
  const [rematching, setRematching] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)

  const myTurn = isMyActionNeeded(session, userId)
  const isCompleted = session.status === 'completed'

  async function commitMove({
    nextState,
    nextTurnUserId,
    status = 'active',
    winnerUserId = null,
    pushBody,
    silentPush = false,
  }: CommitMoveInput) {
    setBusy(true)
    triggerGentleHaptic(14)
    try {
      const { error } = await getSupabaseClient()
        .from('game_sessions')
        .update({
          state_json: nextState,
          current_turn_user_id: status === 'completed' ? null : nextTurnUserId,
          status,
          winner_user_id: winnerUserId,
        })
        .eq('id', session.id)

      if (error) throw error

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['game_session', session.id] }),
        queryClient.invalidateQueries({ queryKey: ['game_sessions', session.couple_id] }),
      ])

      if (!silentPush && (nextTurnUserId === partnerId || status === 'completed' || nextTurnUserId === null)) {
        const defaultBody =
          status === 'completed'
            ? `${myName} finished ${meta.title} — tap to see how it ended!`
            : `Your turn in ${meta.title} with ${myName} ♡`

        notifyPartnerPush({
          title: `${meta.emoji} ${meta.title}`,
          body: pushBody || defaultBody,
          url: `/app/games/little-games/${session.id}`,
          tag: `game-${session.id}`,
        })
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save your move.', 'error')
    } finally {
      setBusy(false)
    }
  }

  function nudgePartner() {
    setNudging(true)
    triggerGentleHaptic([12, 40, 12])
    notifyPartnerPush({
      title: `${meta.emoji} Gentle nudge from ${myName} ♡`,
      body: `${meta.title} is waiting for your turn whenever you’re free.`,
      url: `/app/games/little-games/${session.id}`,
      tag: `nudge-${session.id}`,
    })
    showToast(`Sent a gentle nudge to ${partnerName} ♡`)
    window.setTimeout(() => setNudging(false), 1200)
  }

  async function startRematch() {
    setRematching(true)
    triggerGentleHaptic(18)
    try {
      // Let partner start first on rematch for cozy fairness
      const { state, firstTurnUserId } = meta.createInitialState(partnerId, userId)
      const supabase = getSupabaseClient()

      if (session.status === 'completed') {
        await supabase.from('game_sessions').update({ status: 'archived' }).eq('id', session.id)
      }

      const { data, error } = await supabase
        .from('game_sessions')
        .insert({
          couple_id: session.couple_id,
          game_type: meta.id,
          status: 'active',
          current_turn_user_id: firstTurnUserId,
          state_json: state,
        })
        .select('id')
        .single()

      if (error) throw error

      await queryClient.invalidateQueries({ queryKey: ['game_sessions', session.couple_id] })
      notifyPartnerPush({
        title: `${meta.emoji} Rematch in ${meta.title}!`,
        body: `${myName} set up a fresh board — you’re up first ♡`,
        url: `/app/games/little-games/${data.id}`,
        tag: `game-${data.id}`,
      })
      showToast(`Started a fresh round of ${meta.title}!`)
      navigate(`/app/games/little-games/${data.id}`, { replace: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start rematch.', 'error')
    } finally {
      setRematching(false)
    }
  }

  async function archiveGame() {
    setBusy(true)
    try {
      const { error } = await getSupabaseClient()
        .from('game_sessions')
        .update({ status: 'archived' })
        .eq('id', session.id)
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['game_sessions', session.couple_id] })
      showToast('Tucked game away.')
      navigate('/app/games/little-games', { replace: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not archive game.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const turnLabel = isCompleted
    ? session.winner_user_id
      ? session.winner_user_id === userId
        ? 'You took this round ♡'
        : `${partnerName} took this round ♡`
      : 'Finished together ♡'
    : myTurn
      ? 'Your turn ♡'
      : `Waiting on ${partnerName}`

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          className="inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-1.5 text-xs font-semibold text-muted shadow-sm ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
          to="/app/games/little-games"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All games
        </Link>
        <div className="flex items-center gap-1.5">
          <button
            aria-label="How to play"
            className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-muted shadow-sm ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
            onClick={() => setRulesOpen(true)}
            type="button"
          >
            <HelpCircle className="h-3.5 w-3.5" /> Rules
          </button>
          <button
            aria-label="Tuck away game"
            className="rounded-full bg-card p-1.5 text-muted shadow-sm ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
            disabled={busy}
            onClick={() => void archiveGame()}
            title="Archive game"
            type="button"
          >
            <Archive className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Header & Turn Status Banner */}
      <Card className="bg-gradient-to-br from-rose/15 via-card to-sage/10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-2xl">
              {meta.emoji}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-xl font-semibold text-ink dark:text-warm-100">
                {meta.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted">{meta.tagline}</p>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              isCompleted
                ? 'bg-sage/20 text-sage'
                : myTurn
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-black/[0.04] text-muted dark:bg-white/10'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> {turnLabel}
          </span>
        </div>

        {(!myTurn || isCompleted) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-black/5 pt-3.5 dark:border-white/10">
            {!isCompleted && !myTurn && (
              <Button
                busy={nudging}
                className="min-h-10 flex-1 px-4 py-2 text-xs sm:flex-initial"
                onClick={nudgePartner}
                type="button"
                variant="secondary"
              >
                <BellRing className="h-3.5 w-3.5 text-accent" /> Nudge {partnerName}
              </Button>
            )}
            <Button
              busy={rematching}
              className="min-h-10 flex-1 px-4 py-2 text-xs sm:flex-initial"
              onClick={() => void startRematch()}
              type="button"
              variant={isCompleted ? 'primary' : 'ghost'}
            >
              <RotateCcw className="h-3.5 w-3.5" /> {isCompleted ? 'Play again' : 'Fresh board'}
            </Button>
          </div>
        )}
      </Card>

      {/* Active Game Surface */}
      {children({ myTurn, busy, commitMove })}

      {/* Rules Modal */}
      <Modal onClose={() => setRulesOpen(false)} open={rulesOpen} title={`How to play ${meta.title}`}>
        <p className="text-sm leading-6 text-muted">{meta.rules}</p>
        <p className="mt-3 rounded-2xl bg-black/[0.03] p-3 text-xs leading-5 text-muted dark:bg-white/5">
          Every move saves automatically so you can play live side-by-side or take turns hours apart.
        </p>
        <Button className="mt-5 w-full" onClick={() => setRulesOpen(false)} type="button" variant="secondary">
          Got it
        </Button>
      </Modal>
    </div>
  )
}
