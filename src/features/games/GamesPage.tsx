import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Gamepad2,
  HelpCircle,
  Play,
  Popcorn,
  Shuffle,
  Sparkles,
} from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import type { LittleGameId } from '../../types'
import { isMyActionNeeded, LITTLE_GAME_MAP } from './little-games/registry'
import {
  useGameSessions,
  useGamesRealtime,
  useKnowMeRounds,
  useRouletteCustomPicks,
  useRouletteHistory,
  useWatchPartyMatches,
} from './useGames'

export function GamesPage() {
  const { user } = useAuth()
  const coupleQuery = useCouple()

  const coupleId = coupleQuery.data?.couple.id
  const partnerName = coupleQuery.data?.partner?.display_name.split(' ')[0] || 'your partner'

  const sessionsQuery = useGameSessions(coupleId)
  const knowMeQuery = useKnowMeRounds(coupleId)
  const matchesQuery = useWatchPartyMatches(coupleId)
  const rouletteHistoryQuery = useRouletteHistory(coupleId)
  const rouletteCustomQuery = useRouletteCustomPicks(coupleId)

  useGamesRealtime(coupleId)

  const sessions = sessionsQuery.data ?? []
  const knowMeRounds = knowMeQuery.data ?? []
  const matches = matchesQuery.data ?? []
  const rouletteHistory = rouletteHistoryQuery.data ?? []
  const customPicksCount = rouletteCustomQuery.data?.length ?? 0

  const activeGames = useMemo(
    () =>
      sessions.filter(
        (s) => s.status === 'active' && LITTLE_GAME_MAP.has(s.game_type as LittleGameId),
      ),
    [sessions],
  )

  const myTurnGames = useMemo(() => {
    if (!user) return []
    return activeGames.filter((s) => isMyActionNeeded(s, user.id))
  }, [activeGames, user])

  const knowMeWaitingOnMe = useMemo(() => {
    if (!user) return 0
    return knowMeRounds.filter((r) => {
      const revealed = Boolean(
        r.revealed_at ||
          (r.user1_answer && r.user1_answer.trim() && r.user2_answer && r.user2_answer.trim()),
      )
      if (revealed) return false
      const isUser1 = r.asked_by_user_id === user.id
      const myAns = isUser1 ? r.user1_answer : r.user2_answer
      return !myAns || !myAns.trim()
    }).length
  }, [knowMeRounds, user])

  const revealedKnowMeCount = useMemo(
    () =>
      knowMeRounds.filter((r) =>
        Boolean(
          r.revealed_at ||
            (r.user1_answer && r.user1_answer.trim() && r.user2_answer && r.user2_answer.trim()),
        ),
      ).length,
    [knowMeRounds],
  )

  const unwatchedMatchesCount = useMemo(
    () => matches.filter((m) => !m.watched).length,
    [matches],
  )

  const nextRoulettePlan = useMemo(
    () => rouletteHistory.find((r) => r.status === 'pending') ?? null,
    [rouletteHistory],
  )

  const modules = [
    {
      to: '/app/games/little-games',
      icon: Gamepad2,
      title: 'Little games',
      subtitle: '22 cozy turn-based games',
      detail:
        'Board classics, word puzzles, drawing pads, and story builders that wait patiently for each turn.',
      badge:
        myTurnGames.length > 0
          ? `${myTurnGames.length} your turn ♡`
          : activeGames.length > 0
            ? `${activeGames.length} in progress`
            : '22 playable games',
      highlight: myTurnGames.length > 0,
    },
    {
      to: '/app/games/know-me',
      icon: HelpCircle,
      title: 'How well do you know me?',
      subtitle: '260+ curated prompts • 6 vibes',
      detail:
        'Answer privately, guess what the other will say, and reveal both cards side-by-side — zero scorekeeping.',
      badge:
        knowMeWaitingOnMe > 0
          ? `${knowMeWaitingOnMe} waiting on you ♡`
          : revealedKnowMeCount > 0
            ? `${revealedKnowMeCount} revealed together`
            : 'Draw a card',
      highlight: knowMeWaitingOnMe > 0,
    },
    {
      to: '/app/games/watch-party',
      icon: Popcorn,
      title: 'Watch-party matcher',
      subtitle: '1,380+ movies, series, anime & docs',
      detail:
        'Swipe by mood, genre, and runtime. Whenever you both say yes, celebrate an instant match.',
      badge:
        unwatchedMatchesCount > 0
          ? `${unwatchedMatchesCount} matched to watch`
          : 'Swipe tonight’s pick',
      highlight: false,
    },
    {
      to: '/app/games/roulette',
      icon: Shuffle,
      title: 'A little roulette',
      subtitle: `${(1080 + customPicksCount).toLocaleString()} shared activities`,
      detail:
        'Spin by budget, time, or long-distance friendly ideas — plus your own inside-joke jar & calendar sync.',
      badge: nextRoulettePlan ? '1 plan queued up' : 'Spin the wheel',
      highlight: false,
    },
  ]

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <Card className="bg-gradient-to-br from-rose/18 via-card to-terracotta/12">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-accent">
          <Sparkles className="h-3.5 w-3.5" /> Made for two
        </p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink dark:text-warm-100">
          Play, whenever you’re both around.
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Your games can wait for each other, just like you do — or update live the second{' '}
          {partnerName} plays back.
        </p>

        {/* Live summary pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100">
            {activeGames.length} active {activeGames.length === 1 ? 'game' : 'games'}
          </span>
          <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100">
            {revealedKnowMeCount} prompts revealed
          </span>
          <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100">
            {unwatchedMatchesCount} watchlist {unwatchedMatchesCount === 1 ? 'match' : 'matches'}
          </span>
        </div>
      </Card>

      {/* Quick Resume Strip when turns are waiting on you */}
      {myTurnGames.length > 0 ? (
        <Card className="space-y-2.5 border border-accent/25 bg-gradient-to-r from-accent/10 via-card to-rose/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-accent">
              Your turn right now ♡
            </span>
            <Link
              className="text-xs font-semibold text-muted hover:text-ink dark:hover:text-warm-100"
              to="/app/games/little-games"
            >
              All games →
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {myTurnGames.slice(0, 4).map((session) => {
              const meta = LITTLE_GAME_MAP.get(session.game_type as LittleGameId)
              if (!meta) return null
              return (
                <Link
                  className="flex min-w-0 items-center justify-between gap-2.5 rounded-2xl bg-card/90 px-3.5 py-2.5 ring-1 ring-black/6 transition hover:ring-accent/40 dark:bg-white/[0.04] dark:ring-white/10"
                  key={session.id}
                  to={`/app/games/little-games/${session.id}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-lg" role="img" aria-label={meta.title}>
                      {meta.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink dark:text-warm-100">
                        {meta.title}
                      </p>
                      <p className="truncate text-[11px] text-accent">Your move ♡</p>
                    </div>
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-accent" />
                </Link>
              )
            })}
          </div>
        </Card>
      ) : null}

      {/* Queued Roulette Plan Callout */}
      {nextRoulettePlan ? (
        <Link className="block" to="/app/games/roulette">
          <Card className="flex items-center justify-between gap-3 border border-sage/25 bg-gradient-to-r from-sage/12 to-card p-4 transition hover:border-sage/45">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sage">
                Queued Roulette Plan • {nextRoulettePlan.category}
              </p>
              <p className="mt-0.5 line-clamp-2 font-display text-sm font-semibold text-ink dark:text-warm-100">
                {nextRoulettePlan.activity_text}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-sage" />
          </Card>
        </Link>
      ) : null}

      {/* 4 Core Play Together Modules */}
      <div className="space-y-3">
        {modules.map(({ to, icon: Icon, title, subtitle, detail, badge, highlight }) => (
          <Link className="block" key={to} to={to}>
            <Card className="group flex items-start gap-4 transition hover:border-accent/35">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent transition group-hover:bg-accent group-hover:text-white">
                <Icon className="h-5 w-5" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-ink dark:text-warm-100">
                    {title}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      highlight
                        ? 'bg-accent text-white shadow-sm'
                        : 'bg-black/[0.04] text-muted dark:bg-white/10 dark:text-warm-100/80'
                    }`}
                  >
                    {badge}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-accent/90">{subtitle}</p>
                <p className="mt-1.5 text-sm leading-5 text-muted">{detail}</p>
              </div>

              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
