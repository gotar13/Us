import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Play, Search, Sparkles } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { useToast } from '../../../components/ui/Toast'
import { useAuth } from '../../../hooks/useAuth'
import { useCouple } from '../../../hooks/useCouple'
import { notifyPartnerPush } from '../../../lib/push'
import { getSupabaseClient } from '../../../lib/supabase'
import type { LittleGameCategory, LittleGameId } from '../../../types'
import { triggerGentleHaptic, useGameSessions, useGamesRealtime } from '../useGames'
import { isMyActionNeeded, LITTLE_GAME_MAP, LITTLE_GAMES, type LittleGameMeta } from './registry'

const CATEGORY_TABS: Array<{ key: 'all' | LittleGameCategory; label: string }> = [
  { key: 'all', label: 'All (22)' },
  { key: 'board', label: 'Board & Strategy (8)' },
  { key: 'word', label: 'Word & Brain (7)' },
  { key: 'creative', label: 'Creative & Couple (7)' },
]

export function GameLobby() {
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const sessionsQuery = useGameSessions(coupleId)
  useGamesRealtime(coupleId)

  const [category, setCategory] = useState<'all' | LittleGameCategory>('all')
  const [search, setSearch] = useState('')
  const [startingId, setStartingId] = useState<LittleGameId | null>(null)

  const sessions = sessionsQuery.data ?? []

  const activeSessions = useMemo(() => {
    if (!user) return []
    return sessions
      .filter((s) => s.status === 'active' && LITTLE_GAME_MAP.has(s.game_type as LittleGameId))
      .sort((a, b) => {
        const aMine = isMyActionNeeded(a, user.id) ? 0 : 1
        const bMine = isMyActionNeeded(b, user.id) ? 0 : 1
        if (aMine !== bMine) return aMine - bMine
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      })
  }, [sessions, user])

  const activeByType = useMemo(() => {
    const map = new Map<LittleGameId, string>()
    for (const s of activeSessions) {
      const gid = s.game_type as LittleGameId
      if (!map.has(gid)) map.set(gid, s.id)
    }
    return map
  }, [activeSessions])

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase()
    return LITTLE_GAMES.filter((g) => {
      if (category !== 'all' && g.category !== category) return false
      if (!q) return true
      return g.title.toLowerCase().includes(q) || g.tagline.toLowerCase().includes(q)
    })
  }, [category, search])

  async function launchOrResume(meta: LittleGameMeta) {
    if (!user || !coupleId || !partner) return
    const existingId = activeByType.get(meta.id)
    if (existingId) {
      navigate(`/app/games/little-games/${existingId}`)
      return
    }

    setStartingId(meta.id)
    triggerGentleHaptic(16)
    try {
      const { state, firstTurnUserId } = meta.createInitialState(user.id, partner.id)
      const { data, error } = await getSupabaseClient()
        .from('game_sessions')
        .insert({
          couple_id: coupleId,
          game_type: meta.id,
          status: 'active',
          current_turn_user_id: firstTurnUserId,
          state_json: state,
        })
        .select('id')
        .single()

      if (error) throw error

      await queryClient.invalidateQueries({ queryKey: ['game_sessions', coupleId] })
      const myName = profile?.display_name.split(' ')[0] || 'Your partner'
      notifyPartnerPush({
        title: `${meta.emoji} New ${meta.title} game!`,
        body: `${myName} started a game of ${meta.title} with you ♡`,
        url: `/app/games/little-games/${data.id}`,
        tag: `game-${data.id}`,
      })
      navigate(`/app/games/little-games/${data.id}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start game.', 'error')
    } finally {
      setStartingId(null)
    }
  }

  const partnerFirstName = partner?.display_name.split(' ')[0] || 'partner'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          className="inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-1.5 text-xs font-semibold text-muted shadow-sm ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
          to="/app/games"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Play hub
        </Link>
        <span className="text-xs font-medium text-muted">22 turn-based games</span>
      </div>

      <Card className="bg-gradient-to-br from-rose/15 via-card to-terracotta/10">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Little games</p>
        <h2 className="mt-1.5 font-display text-2xl font-semibold text-ink dark:text-warm-100">
          Pick up your move whenever.
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Play live on the couch together or trade one move over morning coffee and bedtime tea.
        </p>
      </Card>

      {/* Active Games Banner */}
      {user && activeSessions.length > 0 && (
        <Card className="space-y-3 border-accent/25">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
              <Sparkles className="h-3.5 w-3.5" /> In progress ({activeSessions.length})
            </p>
          </div>
          <div className="space-y-2">
            {activeSessions.map((session) => {
              const meta = LITTLE_GAME_MAP.get(session.game_type as LittleGameId)
              if (!meta) return null
              const mine = isMyActionNeeded(session, user.id)
              return (
                <Link
                  className="flex items-center justify-between gap-3 rounded-2xl bg-black/[0.03] px-3.5 py-2.5 transition hover:bg-accent/10 dark:bg-white/5 dark:hover:bg-white/10"
                  key={session.id}
                  to={`/app/games/little-games/${session.id}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-xl">{meta.emoji}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink dark:text-warm-100">
                        {meta.title}
                      </p>
                      <p className="text-xs text-muted">
                        {mine ? 'Your turn ♡' : `Waiting on ${partnerFirstName}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                      mine
                        ? 'bg-accent text-white'
                        : 'bg-card text-muted ring-1 ring-black/5 dark:ring-white/10'
                    }`}
                  >
                    {mine ? 'Play' : 'View'} <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              )
            })}
          </div>
        </Card>
      )}

      {/* Search & Category Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            aria-label="Search games"
            className="w-full rounded-2xl border border-black/5 bg-card py-2.5 pl-10 pr-4 text-sm text-ink shadow-cozy outline-none transition placeholder:text-muted focus:border-accent dark:border-white/10 dark:text-warm-100"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search 22 games…"
            type="search"
            value={search}
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Game categories">
          {CATEGORY_TABS.map((tab) => (
            <button
              aria-selected={category === tab.key}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                category === tab.key
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
              }`}
              key={tab.key}
              onClick={() => setCategory(tab.key)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 22 Games Grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        {filteredGames.map((meta) => {
          const activeId = activeByType.get(meta.id)
          const activeSession = activeId ? activeSessions.find((s) => s.id === activeId) : undefined
          const myTurn = Boolean(user && activeSession && isMyActionNeeded(activeSession, user.id))

          return (
            <Card className="flex flex-col justify-between gap-3" key={meta.id}>
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-xl">
                  {meta.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-ink dark:text-warm-100">{meta.title}</h3>
                    {activeSession && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          myTurn ? 'bg-accent text-white' : 'bg-sage/15 text-sage'
                        }`}
                      >
                        {myTurn ? 'Your turn ♡' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted">{meta.tagline}</p>
                </div>
              </div>

              <Button
                busy={startingId === meta.id}
                className="min-h-10 w-full py-2 text-xs"
                onClick={() => void launchOrResume(meta)}
                type="button"
                variant={activeSession ? 'primary' : 'secondary'}
              >
                <Play className="h-3.5 w-3.5" />
                {activeSession ? (myTurn ? 'Make your move' : 'Open board') : 'Start game'}
              </Button>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
