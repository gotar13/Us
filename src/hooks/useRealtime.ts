import { useEffect } from 'react'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'

type RealtimeTable =
  | 'profiles'
  | 'pings'
  | 'partner_requests'
  | 'couples'
  | 'milestones'
  | 'polaroids'
  | 'memory_places'
  | 'inside_jokes'
  | 'time_capsules'
  | 'game_sessions'
  | 'know_me_rounds'
  | 'watch_party_swipes'
  | 'watch_party_matches'
  | 'roulette_history'
  | 'roulette_custom_picks'
export interface RealtimeChange {
  eventType: string
  new: Record<string, unknown>
}

export function useRealtime(table: RealtimeTable, enabled: boolean, onChange: (change: RealtimeChange) => void, filter?: string) {
  useEffect(() => {
    if (!enabled || !isSupabaseConfigured) return

    const channel = getSupabaseClient()
      .channel(`realtime-${table}-${filter ?? 'all'}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table,
        ...(filter ? { filter } : {}),
      }, (payload) => onChange({
        eventType: payload.eventType,
        new: payload.new as Record<string, unknown>,
      }))
      .subscribe()

    return () => {
      void getSupabaseClient().removeChannel(channel)
    }
  }, [table, enabled, onChange, filter])
}
