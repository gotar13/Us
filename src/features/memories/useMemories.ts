import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { InsideJoke, MemoryPlace, Milestone, Polaroid, TimeCapsule } from '../../lib/database.types'
import { resolvePolaroidImageUrl } from '../../lib/mediaCrypto'
import { getSupabaseClient } from '../../lib/supabase'
import { useRealtime } from '../../hooks/useRealtime'

export interface PolaroidWithUrl extends Polaroid {
  signedUrl: string | null
  rawSignedUrl?: string | null
}

export const MEMORIES_BUCKET = 'memories-media'

export function useMilestones(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['milestones', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<Milestone[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('milestones')
        .select('*')
        .eq('couple_id', coupleId)
        .order('target_date', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export function usePolaroids(coupleId: string | undefined, mediaEncryptionKey?: string | null) {
  return useQuery({
    queryKey: ['polaroids', coupleId],
    enabled: Boolean(coupleId),
    staleTime: 1000 * 60 * 20,
    queryFn: async (): Promise<PolaroidWithUrl[]> => {
      if (!coupleId) return []
      const supabase = getSupabaseClient()
      const { data, error } = await supabase
        .from('polaroids')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
      if (error) throw error
      if (data.length === 0) return []

      const paths = data.map((row) => row.storage_path)
      const { data: signed, error: signError } = await supabase.storage
        .from(MEMORIES_BUCKET)
        .createSignedUrls(paths, 3600)

      const urlMap = new Map<string, string>()
      if (!signError && signed) {
        for (const item of signed) {
          if (item.path && item.signedUrl) {
            urlMap.set(item.path, item.signedUrl)
          }
        }
      } else {
        await Promise.all(
          paths.map(async (path) => {
            const { data: single } = await supabase.storage
              .from(MEMORIES_BUCKET)
              .createSignedUrl(path, 3600)
            if (single?.signedUrl) {
              urlMap.set(path, single.signedUrl)
            }
          }),
        )
      }

      return Promise.all(
        data.map(async (row) => {
          const rawSignedUrl = urlMap.get(row.storage_path) ?? null
          if (!rawSignedUrl) {
            return { ...row, signedUrl: null, rawSignedUrl: null }
          }
          try {
            const resolved = await resolvePolaroidImageUrl(
              row.storage_path,
              rawSignedUrl,
              row.is_encrypted,
              mediaEncryptionKey,
            )
            return { ...row, signedUrl: resolved, rawSignedUrl }
          } catch {
            return { ...row, signedUrl: null, rawSignedUrl }
          }
        }),
      )
    },
  })
}

export function useMemoryPlaces(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['memory_places', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<MemoryPlace[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('memory_places')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useInsideJokes(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['inside_jokes', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<InsideJoke[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('inside_jokes')
        .select('*')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useTimeCapsules(coupleId: string | undefined) {
  return useQuery({
    queryKey: ['time_capsules', coupleId],
    enabled: Boolean(coupleId),
    queryFn: async (): Promise<TimeCapsule[]> => {
      if (!coupleId) return []
      const { data, error } = await getSupabaseClient()
        .from('time_capsules')
        .select('*')
        .eq('couple_id', coupleId)
        .order('unlock_at', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export function useMemoriesRealtime(coupleId: string | undefined) {
  const queryClient = useQueryClient()
  const filter = coupleId ? `couple_id=eq.${coupleId}` : undefined
  const coupleFilter = coupleId ? `id=eq.${coupleId}` : undefined

  const onCoupleChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['couple'] })
  }, [queryClient])

  const onMilestonesChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['milestones', coupleId] })
  }, [queryClient, coupleId])

  const onPolaroidsChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['polaroids', coupleId] })
  }, [queryClient, coupleId])

  const onPlacesChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['memory_places', coupleId] })
  }, [queryClient, coupleId])

  const onJokesChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['inside_jokes', coupleId] })
  }, [queryClient, coupleId])

  const onCapsulesChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['time_capsules', coupleId] })
  }, [queryClient, coupleId])

  useRealtime('couples', Boolean(coupleId), onCoupleChange, coupleFilter)
  useRealtime('milestones', Boolean(coupleId), onMilestonesChange, filter)
  useRealtime('polaroids', Boolean(coupleId), onPolaroidsChange, filter)
  useRealtime('memory_places', Boolean(coupleId), onPlacesChange, filter)
  useRealtime('inside_jokes', Boolean(coupleId), onJokesChange, filter)
  useRealtime('time_capsules', Boolean(coupleId), onCapsulesChange, filter)
}
