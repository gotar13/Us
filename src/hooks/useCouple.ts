import { useQuery } from '@tanstack/react-query'
import type { Profile } from '../lib/database.types'
import { getSupabaseClient } from '../lib/supabase'
import { useAuth } from './useAuth'

export function useCouple() {
  const { user, profile } = useAuth()

  return useQuery({
    queryKey: ['couple', profile?.couple_id, user?.id],
    enabled: Boolean(user && profile?.couple_id),
    refetchInterval: (query) => query.state.data?.partner ? false : 3000,
    queryFn: async () => {
      if (!user || !profile?.couple_id) return null
      const supabase = getSupabaseClient()
      const { data: couple, error: coupleError } = await supabase
        .from('couples').select('*').eq('id', profile.couple_id).single()
      if (coupleError) throw coupleError

      const { data: partner, error: partnerError } = await supabase
        .from('profiles').select('*').eq('couple_id', profile.couple_id).neq('id', user.id).maybeSingle()
      if (partnerError) throw partnerError
      return { couple, partner: partner as Profile | null }
    },
  })
}
