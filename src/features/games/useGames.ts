import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  GameSession,
  KnowMeRound,
  RouletteCustomPick,
  RouletteHistoryRow,
  WatchPartyMatch,
  WatchPartySwipe,
} from '../../lib/database.types'
import { getSupabaseClient } from '../../lib/supabase'
import { useRealtime, type RealtimeChange } from '../../hooks/useRealtime'

export function triggerGentleHaptic(pattern: number | number[] = 12): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern)
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

export function useGameSessions(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['game_sessions', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<GameSession[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('game_sessions')
        .select('*')
        .eq('couple_id', coupleId)
        .neq('status', 'archived')
        .order('updated_at', { ascending: false })
        .limit(60)
      if (error) throw error
      return data
    },
  })
}

export function useGameSession(sessionId: string | undefined, coupleId: string | undefined) {
  return useQuery({
    queryKey: ['game_session', sessionId],
    enabled: Boolean(sessionId && coupleId),
    queryFn: async (): Promise<GameSession | null> => {
      if (!sessionId || !coupleId) return null
      const { data, error } = await getSupabaseClient()
        .from('game_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('couple_id', coupleId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useKnowMeRounds(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['know_me_rounds', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<KnowMeRound[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('know_me_rounds')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

export function useWatchPartySwipes(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['watch_party_swipes', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<WatchPartySwipe[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('watch_party_swipes')
        .select('*')
        .eq('couple_id', coupleId)
      if (error) throw error
      return data
    },
  })
}

export function useWatchPartyMatches(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['watch_party_matches', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<WatchPartyMatch[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('watch_party_matches')
        .select('*')
        .eq('couple_id', coupleId)
        .order('matched_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useRouletteHistory(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['roulette_history', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<RouletteHistoryRow[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('roulette_history')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export function useRouletteCustomPicks(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['roulette_custom_picks', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<RouletteCustomPick[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('roulette_custom_picks')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useGamesRealtime(
  coupleId: string | undefined,
  options?: {
    sessionId?: string
    onNewMatch?: (itemId: string) => void
  },
) {
  const queryClient = useQueryClient()
  const filter = coupleId ? `couple_id=eq.${coupleId}` : undefined
  const sessionId = options?.sessionId
  const onNewMatch = options?.onNewMatch

  const onSessionsChange = useCallback(
    (change: RealtimeChange) => {
      void queryClient.invalidateQueries({ queryKey: ['game_sessions', coupleId] })
      const changedId = typeof change.new?.id === 'string' ? change.new.id : undefined
      if (sessionId && (!changedId || changedId === sessionId)) {
        void queryClient.invalidateQueries({ queryKey: ['game_session', sessionId] })
      } else if (changedId) {
        void queryClient.invalidateQueries({ queryKey: ['game_session', changedId] })
      }
    },
    [queryClient, coupleId, sessionId],
  )

  const onKnowMeChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })
  }, [queryClient, coupleId])

  const onSwipesChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['watch_party_swipes', coupleId] })
  }, [queryClient, coupleId])

  const onMatchesChange = useCallback(
    (change: RealtimeChange) => {
      void queryClient.invalidateQueries({ queryKey: ['watch_party_matches', coupleId] })
      if (change.eventType === 'INSERT' && typeof change.new?.item_id === 'string') {
        onNewMatch?.(change.new.item_id)
      }
    },
    [queryClient, coupleId, onNewMatch],
  )

  const onRouletteHistoryChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['roulette_history', coupleId] })
  }, [queryClient, coupleId])

  const onRouletteCustomChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['roulette_custom_picks', coupleId] })
  }, [queryClient, coupleId])

  useRealtime('game_sessions', Boolean(coupleId), onSessionsChange, filter)
  useRealtime('know_me_rounds', Boolean(coupleId), onKnowMeChange, filter)
  useRealtime('watch_party_swipes', Boolean(coupleId), onSwipesChange, filter)
  useRealtime('watch_party_matches', Boolean(coupleId), onMatchesChange, filter)
  useRealtime('roulette_history', Boolean(coupleId), onRouletteHistoryChange, filter)
  useRealtime('roulette_custom_picks', Boolean(coupleId), onRouletteCustomChange, filter)
}
