import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Clock,
  Dices,
  Film,
  Heart,
  Popcorn,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../components/ui/Toast'
import { useAuth } from '../../../hooks/useAuth'
import { useCouple } from '../../../hooks/useCouple'
import type { WatchPartyMatch, WatchSwipeDecision } from '../../../lib/database.types'
import { notifyPartnerPush } from '../../../lib/push'
import { getSupabaseClient } from '../../../lib/supabase'
import type { WatchCatalogItem, WatchMediaType, WatchMood } from '../../../types'
import {
  triggerGentleHaptic,
  useGamesRealtime,
  useWatchPartyMatches,
  useWatchPartySwipes,
} from '../useGames'
import {
  fetchOptionalTmdbPoster,
  isTmdbConfigured,
  WATCH_CATALOG,
  WATCH_CATALOG_MAP,
  WATCH_GENRES,
  WATCH_MOODS,
  WATCH_TYPES,
} from './data/catalog'

const RUNTIME_PRESETS: Array<{ label: string; maxMin: number | null }> = [
  { label: 'Any length', maxMin: null },
  { label: '≤ 35m', maxMin: 35 },
  { label: '≤ 95m', maxMin: 95 },
  { label: '≤ 120m', maxMin: 120 },
  { label: '≤ 150m', maxMin: 150 },
]

const MOOD_POSTER_GRADIENTS: Record<WatchMood, string> = {
  Cozy: 'from-[#4a2e2b] via-[#6e4237] to-[#2c1f24]',
  Laugh: 'from-[#4f3524] via-[#7c4d32] to-[#2b2129]',
  Thrilling: 'from-[#23202d] via-[#4a2836] to-[#17151f]',
  'Mind-bending': 'from-[#21263a] via-[#3f3154] to-[#181726]',
  Cry: 'from-[#2c2a3e] via-[#5c3d52] to-[#1e1b28]',
  Background: 'from-[#26352d] via-[#3d5447] to-[#1c2321]',
}

function formatRuntime(item: WatchCatalogItem): string {
  const mins = item.runtimeMin
  if (item.type === 'Series' || (item.type === 'Anime' && mins <= 65)) {
    return `${mins}m / ep`
  }
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  const rem = mins % 60
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

interface PosterArtworkProps {
  item: WatchCatalogItem
  compact?: boolean
  superBadge?: boolean
}

function WatchPosterArtwork({ item, compact = false, superBadge = false }: PosterArtworkProps) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null)
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setPosterUrl(null)
    setImgFailed(false)
    if (!isTmdbConfigured) return
    void fetchOptionalTmdbPoster(item).then((url) => {
      if (!cancelled) setPosterUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [item])

  const primaryMood = item.mood[0] ?? 'Cozy'
  const gradient = MOOD_POSTER_GRADIENTS[primaryMood] ?? MOOD_POSTER_GRADIENTS.Cozy
  const showImage = Boolean(posterUrl && !imgFailed)

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${gradient} text-white shadow-inner ${
        compact ? 'h-36' : 'h-60 sm:h-64'
      }`}
    >
      {/* Decorative editorial backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-terracotta/25 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-rose/20 blur-2xl"
      />

      {showImage && posterUrl ? (
        <img
          alt={`${item.title} poster`}
          className="absolute inset-0 h-full w-full object-cover opacity-85"
          draggable={false}
          onError={() => setImgFailed(true)}
          src={posterUrl}
        />
      ) : null}

      <div
        aria-hidden="true"
        className={`absolute inset-0 ${
          showImage
            ? 'bg-gradient-to-t from-black/90 via-black/45 to-black/25'
            : 'bg-gradient-to-t from-black/65 via-transparent to-black/15'
        }`}
      />

      {/* Top row badges */}
      <div className="relative z-10 flex h-full flex-col justify-between p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-white backdrop-blur-md">
              {item.type === 'Series' || item.type === 'Anime' ? (
                <Tv className="h-3 w-3" />
              ) : (
                <Film className="h-3 w-3" />
              )}
              {item.type}
            </span>
            {superBadge ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-sm">
                <Sparkles className="h-3 w-3" /> Must Watch
              </span>
            ) : null}
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-xs font-semibold text-amber-300 backdrop-blur-md">
            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
            {item.rating}
          </span>
        </div>

        {/* Bottom typographic lockup */}
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-white/80">
            <span>{item.year}</span>
            <span aria-hidden="true">•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatRuntime(item)}
            </span>
          </div>
          <h3
            className={`break-words font-display font-semibold leading-snug text-white drop-shadow-sm ${
              compact ? 'line-clamp-2 text-lg' : 'line-clamp-2 text-2xl sm:text-[1.65rem]'
            }`}
          >
            {item.title}
          </h3>
        </div>
      </div>
    </div>
  )
}

interface SwipeTopCardProps {
  item: WatchCatalogItem
  disabled: boolean
  onDecision: (decision: WatchSwipeDecision) => void
}

function SwipeTopCard({ item, disabled, onDecision }: SwipeTopCardProps) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-200, 0, 200], [-9, 0, 9])
  const yesOpacity = useTransform(x, [25, 105], [0, 1])
  const noOpacity = useTransform(x, [-105, -25], [1, 0])
  const superOpacity = useTransform(y, [-105, -25], [1, 0])

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (disabled) return
    if (info.offset.y < -95 && Math.abs(info.offset.x) < 100) {
      onDecision('super')
      return
    }
    if (info.offset.x > 95) {
      onDecision('yes')
      return
    }
    if (info.offset.x < -95) {
      onDecision('no')
    }
  }

  return (
    <motion.div
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="relative touch-pan-y select-none"
      drag={!disabled}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.82}
      initial={{ opacity: 0, scale: 0.97, y: 8 }}
      onDragEnd={handleDragEnd}
      style={{ x, y, rotate }}
      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
      whileTap={{ cursor: 'grabbing' }}
    >
      {/* Live drag stamps */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-5 top-5 z-20 rounded-xl border-2 border-emerald-300 bg-emerald-500/85 px-3 py-1 text-xs font-bold uppercase tracking-widest text-white shadow-lg"
        style={{ opacity: yesOpacity }}
      >
        Want to Watch ♡
      </motion.div>
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-5 z-20 rounded-xl border-2 border-rose-200 bg-stone-900/85 px-3 py-1 text-xs font-bold uppercase tracking-widest text-rose-200 shadow-lg"
        style={{ opacity: noOpacity }}
      >
        Pass
      </motion.div>
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-5 z-20 mx-auto w-fit rounded-xl border-2 border-amber-200 bg-amber-500/90 px-3 py-1 text-xs font-bold uppercase tracking-widest text-stone-950 shadow-lg"
        style={{ opacity: superOpacity }}
      >
        Must Watch ★
      </motion.div>

      <Card className="space-y-4 border border-black/5 p-4 shadow-cozy dark:border-white/10 sm:p-5">
        <WatchPosterArtwork item={item} />

        {/* Mood & Genre tags */}
        <div className="flex flex-wrap items-center gap-1.5">
          {item.mood.map((mood) => (
            <span
              className="rounded-full bg-accent/12 px-2.5 py-0.5 text-xs font-semibold text-accent"
              key={mood}
            >
              {mood}
            </span>
          ))}
          {item.genres.map((genre) => (
            <span
              className="rounded-full bg-black/[0.04] px-2.5 py-0.5 text-xs font-medium text-muted dark:bg-white/10"
              key={genre}
            >
              {genre}
            </span>
          ))}
        </div>

        {/* Synopsis */}
        <p className="text-sm leading-6 text-ink/90 dark:text-warm-100/90">{item.synopsis}</p>

        {/* Streaming tags */}
        {item.streamingTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-3 dark:border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Where to look:
            </span>
            {item.streamingTags.map((tag) => (
              <span
                className="rounded-lg border border-black/8 bg-black/[0.025] px-2 py-0.5 text-[11px] font-semibold text-ink dark:border-white/10 dark:bg-white/[0.05] dark:text-warm-100"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </Card>
    </motion.div>
  )
}

export function WatchPartyPage() {
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const swipesQuery = useWatchPartySwipes(coupleId)
  const matchesQuery = useWatchPartyMatches(coupleId)

  const celebratedIdsRef = useRef<Set<string>>(new Set())
  const [celebratingItem, setCelebratingItem] = useState<WatchCatalogItem | null>(null)

  const handleRealtimeMatch = useCallback((itemId: string) => {
    if (celebratedIdsRef.current.has(itemId)) return
    const item = WATCH_CATALOG_MAP.get(itemId)
    if (!item) return
    celebratedIdsRef.current.add(itemId)
    triggerGentleHaptic([20, 45, 30])
    setCelebratingItem(item)
  }, [])

  useGamesRealtime(coupleId, { onNewMatch: handleRealtimeMatch })

  const [tab, setTab] = useState<'swipe' | 'watchlist'>('swipe')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [typeFilter, setTypeFilter] = useState<'All' | WatchMediaType>('All')
  const [moodFilter, setMoodFilter] = useState<'All' | WatchMood>('All')
  const [genreFilter, setGenreFilter] = useState<string>('All')
  const [maxRuntime, setMaxRuntime] = useState<number | null>(null)

  // Optimistic local decisions while DB writes complete
  const [optimisticSwipes, setOptimisticSwipes] = useState<Record<string, WatchSwipeDecision>>({})
  const [lastSwipedId, setLastSwipedId] = useState<string | null>(null)
  const [swiping, setSwiping] = useState(false)

  // Watchlist tab state
  const [watchlistFilter, setWatchlistFilter] = useState<'unwatched' | 'watched' | 'all'>('unwatched')
  const [watchlistType, setWatchlistType] = useState<'All' | WatchMediaType>('All')
  const [tonightPickId, setTonightPickId] = useState<string | null>(null)
  const [updatingMatchId, setUpdatingMatchId] = useState<string | null>(null)

  const myName = profile?.display_name.split(' ')[0] || 'Your partner'
  const partnerName = partner?.display_name.split(' ')[0] || 'your partner'

  const swipes = swipesQuery.data ?? []
  const matches = matchesQuery.data ?? []

  // Pre-seed already existing matches into celebratedIdsRef on initial load so old matches don't pop modal
  useEffect(() => {
    for (const m of matches) {
      celebratedIdsRef.current.add(m.item_id)
    }
  }, [matches])

  const { myDecisions, partnerDecisions } = useMemo(() => {
    const mine = new Map<string, WatchSwipeDecision>()
    const theirs = new Map<string, WatchSwipeDecision>()
    for (const row of swipes) {
      if (row.user_id === user?.id) {
        mine.set(row.item_id, row.decision)
      } else {
        theirs.set(row.item_id, row.decision)
      }
    }
    for (const [id, dec] of Object.entries(optimisticSwipes)) {
      mine.set(id, dec)
    }
    return { myDecisions: mine, partnerDecisions: theirs }
  }, [swipes, user?.id, optimisticSwipes])

  const deck = useMemo(() => {
    const seedPrefix = coupleId ?? 'us-couple'
    const filtered = WATCH_CATALOG.filter((item) => {
      if (myDecisions.has(item.id)) return false
      if (typeFilter !== 'All' && item.type !== typeFilter) return false
      if (moodFilter !== 'All' && !item.mood.includes(moodFilter)) return false
      if (genreFilter !== 'All' && !item.genres.includes(genreFilter)) return false
      if (maxRuntime !== null && item.runtimeMin > maxRuntime) return false
      return true
    })

    // Deterministic couple-seeded shuffle, gently boosting items partner liked so matches happen organically
    return [...filtered].sort((a, b) => {
      const partnerLikedA =
        partnerDecisions.get(a.id) === 'yes' || partnerDecisions.get(a.id) === 'super'
      const partnerLikedB =
        partnerDecisions.get(b.id) === 'yes' || partnerDecisions.get(b.id) === 'super'
      const hashA = hashSeed(`${seedPrefix}:${a.id}`)
      const hashB = hashSeed(`${seedPrefix}:${b.id}`)
      // Interleave partner likes near the front ~1 in every 3 cards without making every first card an obvious match
      const scoreA = (hashA % 1000) - (partnerLikedA ? 680 : 0)
      const scoreB = (hashB % 1000) - (partnerLikedB ? 680 : 0)
      return scoreA - scoreB
    })
  }, [coupleId, myDecisions, partnerDecisions, typeFilter, moodFilter, genreFilter, maxRuntime])

  const topItem = deck[0] ?? null
  const nextItem = deck[1] ?? null

  const activeFilterCount =
    (typeFilter !== 'All' ? 1 : 0) +
    (moodFilter !== 'All' ? 1 : 0) +
    (genreFilter !== 'All' ? 1 : 0) +
    (maxRuntime !== null ? 1 : 0)

  function resetFilters() {
    setTypeFilter('All')
    setMoodFilter('All')
    setGenreFilter('All')
    setMaxRuntime(null)
  }

  const handleSwipe = useCallback(
    async (item: WatchCatalogItem, decision: WatchSwipeDecision) => {
      if (!coupleId || !user || swiping) return
      triggerGentleHaptic(decision === 'super' ? [14, 30, 18] : 10)
      setSwiping(true)
      setOptimisticSwipes((prev) => ({ ...prev, [item.id]: decision }))
      setLastSwipedId(item.id)

      const partnerVote = partnerDecisions.get(item.id)
      const isInstantMatch =
        (decision === 'yes' || decision === 'super') &&
        (partnerVote === 'yes' || partnerVote === 'super')

      if (isInstantMatch && !celebratedIdsRef.current.has(item.id)) {
        celebratedIdsRef.current.add(item.id)
        triggerGentleHaptic([20, 45, 30])
        setCelebratingItem(item)
      }

      try {
        const supabase = getSupabaseClient()
        const hadExistingServerRow = swipes.some(
          (s) => s.user_id === user.id && s.item_id === item.id,
        )

        if (hadExistingServerRow) {
          const { error } = await supabase
            .from('watch_party_swipes')
            .update({ decision })
            .eq('couple_id', coupleId)
            .eq('user_id', user.id)
            .eq('item_id', item.id)
          if (error) throw error
        } else {
          const { error } = await supabase.from('watch_party_swipes').insert({
            couple_id: coupleId,
            user_id: user.id,
            item_id: item.id,
            decision,
          })
          if (error) {
            if (error.code === '23505') {
              const { error: updateErr } = await supabase
                .from('watch_party_swipes')
                .update({ decision })
                .eq('couple_id', coupleId)
                .eq('user_id', user.id)
                .eq('item_id', item.id)
              if (updateErr) throw updateErr
            } else {
              throw error
            }
          }
        }

        if (isInstantMatch) {
          // Safe fallback alongside DB trigger (ignoreDuplicates generates ON CONFLICT DO NOTHING)
          await supabase
            .from('watch_party_matches')
            .upsert(
              { couple_id: coupleId, item_id: item.id },
              { onConflict: 'couple_id,item_id', ignoreDuplicates: true },
            )

          notifyPartnerPush({
            title: '🍿 Watch-Party Match!',
            body: `${myName} also wants to watch "${item.title}"!`,
            url: '/app/games/watch-party',
            tag: `watch-match-${item.id}`,
          })
          void queryClient.invalidateQueries({ queryKey: ['watch_party_matches', coupleId] })
        }

        void queryClient.invalidateQueries({ queryKey: ['watch_party_swipes', coupleId] })
      } catch (err) {
        setOptimisticSwipes((prev) => {
          const copy = { ...prev }
          delete copy[item.id]
          return copy
        })
        showToast(err instanceof Error ? err.message : 'Could not save swipe.', 'error')
      } finally {
        setSwiping(false)
      }
    },
    [coupleId, user, swiping, partnerDecisions, swipes, myName, queryClient, showToast],
  )

  // Desktop arrow-key shortcuts on Swipe tab
  useEffect(() => {
    if (tab !== 'swipe' || !topItem || celebratingItem) return
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (!topItem) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        void handleSwipe(topItem, 'no')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        void handleSwipe(topItem, 'yes')
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        void handleSwipe(topItem, 'super')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tab, topItem, celebratingItem, handleSwipe])

  async function undoLastSwipe() {
    if (!coupleId || !user || !lastSwipedId || swiping) return
    const targetId = lastSwipedId
    setLastSwipedId(null)
    setOptimisticSwipes((prev) => {
      const copy = { ...prev }
      delete copy[targetId]
      return copy
    })
    try {
      const { error } = await getSupabaseClient()
        .from('watch_party_swipes')
        .delete()
        .eq('couple_id', coupleId)
        .eq('user_id', user.id)
        .eq('item_id', targetId)
      if (error) throw error
      void queryClient.invalidateQueries({ queryKey: ['watch_party_swipes', coupleId] })
      showToast('Brought the last card back.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not undo swipe.', 'error')
    }
  }

  const enrichedMatches = useMemo(() => {
    return matches
      .map((match) => {
        const item = WATCH_CATALOG_MAP.get(match.item_id)
        if (!item) return null
        const isSuper =
          myDecisions.get(match.item_id) === 'super' ||
          partnerDecisions.get(match.item_id) === 'super'
        return { match, item, isSuper }
      })
      .filter(
        (entry): entry is { match: WatchPartyMatch; item: WatchCatalogItem; isSuper: boolean } =>
          entry !== null,
      )
  }, [matches, myDecisions, partnerDecisions])

  const unwatchedMatches = useMemo(
    () => enrichedMatches.filter((e) => !e.match.watched),
    [enrichedMatches],
  )

  const filteredMatches = useMemo(() => {
    return enrichedMatches.filter(({ match, item }) => {
      if (watchlistFilter === 'unwatched' && match.watched) return false
      if (watchlistFilter === 'watched' && !match.watched) return false
      if (watchlistType !== 'All' && item.type !== watchlistType) return false
      return true
    })
  }, [enrichedMatches, watchlistFilter, watchlistType])

  const tonightSpotlight = useMemo(
    () => enrichedMatches.find((e) => e.item.id === tonightPickId) ?? null,
    [enrichedMatches, tonightPickId],
  )

  function pickRandomForTonight() {
    const pool = unwatchedMatches.filter(
      (e) => watchlistType === 'All' || e.item.type === watchlistType,
    )
    if (pool.length === 0) {
      showToast('No unwatched matches in this filter yet — swipe a few titles!', 'error')
      return
    }
    triggerGentleHaptic([14, 30, 14])
    const candidates =
      pool.length > 1 && tonightPickId ? pool.filter((e) => e.item.id !== tonightPickId) : pool
    const picked = candidates[Math.floor(Math.random() * candidates.length)]
    setTonightPickId(picked.item.id)
    showToast(`Tonight’s pick: ${picked.item.title} 🍿`)
  }

  async function toggleWatched(match: WatchPartyMatch, title: string) {
    if (!coupleId) return
    setUpdatingMatchId(match.id)
    const nextWatched = !match.watched
    try {
      const { error } = await getSupabaseClient()
        .from('watch_party_matches')
        .update({ watched: nextWatched })
        .eq('id', match.id)
        .eq('couple_id', coupleId)
      if (error) throw error
      if (nextWatched && tonightPickId === match.item_id) {
        setTonightPickId(null)
      }
      void queryClient.invalidateQueries({ queryKey: ['watch_party_matches', coupleId] })
      showToast(nextWatched ? `Marked "${title}" as watched ✓` : `Moved "${title}" back to watchlist`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update watchlist.', 'error')
    } finally {
      setUpdatingMatchId(null)
    }
  }

  async function removeMatch(match: WatchPartyMatch) {
    if (!coupleId) return
    setUpdatingMatchId(match.id)
    try {
      const { error } = await getSupabaseClient()
        .from('watch_party_matches')
        .delete()
        .eq('id', match.id)
        .eq('couple_id', coupleId)
      if (error) throw error
      if (tonightPickId === match.item_id) setTonightPickId(null)
      void queryClient.invalidateQueries({ queryKey: ['watch_party_matches', coupleId] })
      showToast('Removed from shared watchlist.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove match.', 'error')
    } finally {
      setUpdatingMatchId(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-ink dark:hover:text-warm-100"
          to="/app/games"
        >
          <ArrowLeft className="h-4 w-4" /> Play together
        </Link>
        <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
          {WATCH_CATALOG.length.toLocaleString()} curated titles
        </span>
      </div>

      <Card className="bg-gradient-to-br from-terracotta/15 via-card to-plum/10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">
              Zero endless scrolling
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ink dark:text-warm-100">
              Watch-Party Matcher
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              Swipe on your own time. Whenever you and {partnerName} both say yes, it lands in your
              shared watchlist.
            </p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent">
            <Popcorn className="h-5 w-5" />
          </span>
        </div>

        {!isTmdbConfigured && (
          <p className="mt-3 rounded-xl bg-card/80 px-3.5 py-3 text-xs leading-5 text-muted">
            Want movie and series posters? Add{' '}
            <code className="rounded bg-black/5 px-1 py-0.5 font-semibold text-ink dark:bg-white/10 dark:text-warm-100">
              VITE_TMDB_API_KEY
            </code>{' '}
            to your Vercel environment variables, then redeploy. Without it, titles show gradient
            artwork instead.
          </p>
        )}

        {/* Mode Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-black/[0.04] p-1 dark:bg-white/[0.06]">
          <button
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'swipe'
                ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                : 'text-muted hover:text-ink dark:hover:text-warm-100'
            }`}
            onClick={() => setTab('swipe')}
            type="button"
          >
            Swipe Deck ({deck.length.toLocaleString()})
          </button>
          <button
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'watchlist'
                ? 'bg-card text-ink shadow-sm dark:text-warm-100'
                : 'text-muted hover:text-ink dark:hover:text-warm-100'
            }`}
            onClick={() => setTab('watchlist')}
            type="button"
          >
            <span>Watchlist</span>
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-bold text-accent">
              {unwatchedMatches.length}
            </span>
          </button>
        </div>
      </Card>

      {tab === 'swipe' ? (
        <div className="space-y-3.5">
          {/* Quick Type Pills + Filter Drawer Toggle */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
                {(['All', ...WATCH_TYPES] as const).map((t) => (
                  <button
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      typeFilter === t
                        ? 'bg-accent text-white shadow-sm'
                        : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
                    }`}
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    type="button"
                  >
                    {t}
                  </button>
                ))}
              </div>

              <button
                aria-expanded={filtersOpen}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filtersOpen || activeFilterCount > 0
                    ? 'bg-ink text-white dark:bg-warm-100 dark:text-stone-900'
                    : 'bg-card text-ink ring-1 ring-black/8 dark:text-warm-100 dark:ring-white/10'
                }`}
                onClick={() => setFiltersOpen((v) => !v)}
                type="button"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>
            </div>

            {filtersOpen ? (
              <Card className="space-y-3.5 p-4">
                {/* Moods */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Mood
                    </span>
                    {activeFilterCount > 0 ? (
                      <button
                        className="text-xs font-semibold text-accent hover:underline"
                        onClick={resetFilters}
                        type="button"
                      >
                        Reset all
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', ...WATCH_MOODS] as const).map((m) => (
                      <button
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          moodFilter === m
                            ? 'bg-accent text-white'
                            : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                        }`}
                        key={m}
                        onClick={() => setMoodFilter(m)}
                        type="button"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Genre + Max Runtime */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 text-xs font-semibold uppercase tracking-wider text-muted">
                    <span>Genre</span>
                    <select
                      className="w-full rounded-xl border border-stone-200 bg-white/90 px-3 py-2 text-sm font-medium normal-case tracking-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-stone-900 dark:text-warm-100"
                      onChange={(e) => setGenreFilter(e.target.value)}
                      value={genreFilter}
                    >
                      <option value="All">All genres</option>
                      {WATCH_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
                      Max runtime
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {RUNTIME_PRESETS.map((preset) => (
                        <button
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            maxRuntime === preset.maxMin
                              ? 'bg-accent text-white'
                              : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                          }`}
                          key={preset.label}
                          onClick={() => setMaxRuntime(preset.maxMin)}
                          type="button"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            ) : null}
          </div>

          {/* Card Stack */}
          {topItem ? (
            <div className="space-y-4">
              <div className="relative pt-1">
                {/* Underlying preview card */}
                {nextItem ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-3 -z-10 scale-[0.97] opacity-55 transition"
                  >
                    <Card className="p-4">
                      <WatchPosterArtwork item={nextItem} />
                    </Card>
                  </div>
                ) : null}

                <SwipeTopCard
                  disabled={swiping}
                  item={topItem}
                  key={topItem.id}
                  onDecision={(decision) => void handleSwipe(topItem, decision)}
                />
              </div>

              {/* Tactile Swipe Controls */}
              <div className="flex items-center justify-center gap-3 sm:gap-5">
                {lastSwipedId ? (
                  <button
                    aria-label="Undo last swipe"
                    className="grid h-11 w-11 place-items-center rounded-full bg-card text-muted ring-1 ring-black/8 transition hover:text-ink active:scale-95 dark:ring-white/12 dark:hover:text-warm-100"
                    disabled={swiping}
                    onClick={() => void undoLastSwipe()}
                    title="Undo last swipe"
                    type="button"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                ) : null}

                <button
                  aria-label="Pass"
                  className="inline-flex h-14 min-w-[5.25rem] items-center justify-center gap-1.5 rounded-2xl bg-card px-4 text-sm font-semibold text-muted shadow-cozy ring-1 ring-black/8 transition hover:bg-black/[0.03] hover:text-ink active:scale-95 dark:ring-white/12 dark:hover:bg-white/10 dark:hover:text-warm-100"
                  disabled={swiping}
                  onClick={() => void handleSwipe(topItem, 'no')}
                  type="button"
                >
                  <X className="h-5 w-5 text-rose-400" />
                  <span>Pass</span>
                </button>

                <button
                  aria-label="Must Watch"
                  className="inline-flex h-14 min-w-[5.75rem] items-center justify-center gap-1.5 rounded-2xl bg-amber-500/15 px-4 text-sm font-semibold text-amber-700 shadow-cozy ring-1 ring-amber-500/30 transition hover:bg-amber-500/25 active:scale-95 dark:text-amber-300"
                  disabled={swiping}
                  onClick={() => void handleSwipe(topItem, 'super')}
                  type="button"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Must</span>
                </button>

                <button
                  aria-label="Want to Watch"
                  className="inline-flex h-14 min-w-[5.75rem] items-center justify-center gap-1.5 rounded-2xl bg-accent px-5 text-sm font-semibold text-white shadow-cozy transition hover:brightness-95 active:scale-95"
                  disabled={swiping}
                  onClick={() => void handleSwipe(topItem, 'yes')}
                  type="button"
                >
                  <Heart className="h-5 w-5 fill-white/90" />
                  <span>Watch</span>
                </button>
              </div>

              <p className="text-center text-xs text-muted">
                Drag left to pass, right for want-to-watch, or up for must-watch •{' '}
                {myDecisions.size.toLocaleString()} rated by you
              </p>
            </div>
          ) : (
            <Card className="space-y-3 py-10 text-center">
              <p className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                {activeFilterCount > 0
                  ? 'No unswiped titles match these filters'
                  : 'You’ve explored the entire catalog!'}
              </p>
              <p className="mx-auto max-w-sm text-sm text-muted">
                {activeFilterCount > 0
                  ? 'Try loosening a mood, genre, or runtime filter to uncover more picks.'
                  : 'Check your Shared Watchlist to pick something cozy for tonight.'}
              </p>
              {activeFilterCount > 0 ? (
                <div className="pt-1">
                  <Button onClick={resetFilters} type="button" variant="secondary">
                    Reset filters
                  </Button>
                </div>
              ) : (
                <div className="pt-1">
                  <Button onClick={() => setTab('watchlist')} type="button">
                    Open Shared Watchlist
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      ) : (
        /* SHARED WATCHLIST TAB */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'unwatched', label: `To Watch (${unwatchedMatches.length})` },
                  {
                    id: 'watched',
                    label: `Watched (${enrichedMatches.length - unwatchedMatches.length})`,
                  },
                  { id: 'all', label: `All (${enrichedMatches.length})` },
                ] as const
              ).map((pill) => (
                <button
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    watchlistFilter === pill.id
                      ? 'bg-accent text-white'
                      : 'bg-card text-muted ring-1 ring-black/5 hover:text-ink dark:ring-white/10 dark:hover:text-warm-100'
                  }`}
                  key={pill.id}
                  onClick={() => setWatchlistFilter(pill.id)}
                  type="button"
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <Button
              disabled={unwatchedMatches.length === 0}
              onClick={pickRandomForTonight}
              type="button"
              variant="secondary"
            >
              <Dices className="h-4 w-4 text-accent" />
              <span>Pick random for tonight</span>
            </Button>
          </div>

          {/* Optional Type filter row inside Watchlist */}
          {enrichedMatches.length > 0 ? (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(['All', ...WATCH_TYPES] as const).map((t) => (
                <button
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    watchlistType === t
                      ? 'bg-ink text-white dark:bg-warm-100 dark:text-stone-900'
                      : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10 dark:hover:text-warm-100'
                  }`}
                  key={t}
                  onClick={() => setWatchlistType(t)}
                  type="button"
                >
                  {t}
                </button>
              ))}
            </div>
          ) : null}

          {/* Tonight's Random Spotlight */}
          {tonightSpotlight ? (
            <motion.div
              animate={{ opacity: 1, scale: 1 }}
              initial={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.22 }}
            >
              <Card className="space-y-3 border-2 border-accent/45 bg-gradient-to-br from-accent/12 via-card to-amber-500/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white">
                    <Sparkles className="h-3.5 w-3.5" /> Tonight’s random pick
                  </span>
                  <button
                    className="text-xs font-medium text-muted hover:text-ink dark:hover:text-warm-100"
                    onClick={() => setTonightPickId(null)}
                    type="button"
                  >
                    Dismiss
                  </button>
                </div>
                <WatchPosterArtwork
                  compact
                  item={tonightSpotlight.item}
                  superBadge={tonightSpotlight.isSuper}
                />
                <p className="text-sm leading-6 text-muted">{tonightSpotlight.item.synopsis}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {tonightSpotlight.item.streamingTags.map((tag) => (
                      <span
                        className="rounded-lg bg-black/[0.05] px-2 py-0.5 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
                        key={tag}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={pickRandomForTonight} type="button" variant="secondary">
                      <Dices className="h-4 w-4" /> Re-roll
                    </Button>
                    <Button
                      busy={updatingMatchId === tonightSpotlight.match.id}
                      onClick={() =>
                        void toggleWatched(tonightSpotlight.match, tonightSpotlight.item.title)
                      }
                      type="button"
                    >
                      <Check className="h-4 w-4" /> Mark watched
                    </Button>
                  </div>
                </div>
              </Card>
            </motion.div>
          ) : null}

          {filteredMatches.length === 0 ? (
            <Card className="space-y-3 py-10 text-center">
              <p className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                {enrichedMatches.length === 0
                  ? 'No shared matches yet'
                  : 'Nothing in this watchlist view'}
              </p>
              <p className="mx-auto max-w-sm text-sm text-muted">
                {enrichedMatches.length === 0
                  ? `Swipe right on titles that catch your eye — as soon as ${partnerName} agrees, they’ll show up right here.`
                  : 'Switch tabs above or swipe a few more cards together.'}
              </p>
              {enrichedMatches.length === 0 ? (
                <div className="pt-1">
                  <Button onClick={() => setTab('swipe')} type="button">
                    Start swiping
                  </Button>
                </div>
              ) : null}
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredMatches.map(({ match, item, isSuper }) => (
                <Card className="flex flex-col justify-between space-y-3 p-4" key={match.id}>
                  <div className="space-y-3">
                    <WatchPosterArtwork compact item={item} superBadge={isSuper} />
                    <div className="flex flex-wrap gap-1">
                      {item.mood.map((m) => (
                        <span
                          className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent"
                          key={m}
                        >
                          {m}
                        </span>
                      ))}
                      {item.streamingTags.slice(0, 3).map((tag) => (
                        <span
                          className="rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] font-medium text-muted dark:bg-white/10"
                          key={tag}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <p className="line-clamp-3 text-xs leading-5 text-muted">{item.synopsis}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-black/5 pt-2.5 dark:border-white/10">
                    <button
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        match.watched
                          ? 'bg-sage/15 text-sage hover:bg-sage/25'
                          : 'bg-accent/12 text-accent hover:bg-accent/20'
                      }`}
                      disabled={updatingMatchId === match.id}
                      onClick={() => void toggleWatched(match, item.title)}
                      type="button"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{match.watched ? 'Watched ✓' : 'Mark as Watched'}</span>
                    </button>

                    <button
                      aria-label={`Remove ${item.title} from watchlist`}
                      className="rounded-xl p-2 text-muted transition hover:bg-black/5 hover:text-rose-500 dark:hover:bg-white/10"
                      disabled={updatingMatchId === match.id}
                      onClick={() => void removeMatch(match)}
                      title="Remove match"
                      type="button"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Celebratory Instant Match Modal */}
      <Modal
        onClose={() => setCelebratingItem(null)}
        open={Boolean(celebratingItem)}
        title="It’s a Watch-Party Match! 🍿"
      >
        {celebratingItem ? (
          <div className="space-y-4">
            <p className="text-sm leading-6 text-muted">
              You and {partnerName} both want to watch{' '}
              <strong className="text-ink dark:text-warm-100">{celebratingItem.title}</strong>!
            </p>

            <WatchPosterArtwork
              item={celebratingItem}
              superBadge={
                myDecisions.get(celebratingItem.id) === 'super' ||
                partnerDecisions.get(celebratingItem.id) === 'super'
              }
            />

            <p className="text-xs leading-5 text-muted">{celebratingItem.synopsis}</p>

            {celebratingItem.streamingTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {celebratingItem.streamingTags.map((tag) => (
                  <span
                    className="rounded-lg bg-black/[0.05] px-2.5 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
                    key={tag}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="flex-1"
                onClick={() => setCelebratingItem(null)}
                type="button"
                variant="secondary"
              >
                Keep swiping
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  setCelebratingItem(null)
                  setTab('watchlist')
                }}
                type="button"
              >
                View Watchlist
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
