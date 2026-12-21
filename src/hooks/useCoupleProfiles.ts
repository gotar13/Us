import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Couple, Profile } from '../lib/database.types'
import { getSupabaseClient } from '../lib/supabase'
import type {
  CoupleDetailsPatch,
  CoupleMoodPatch,
  ProfileDetailsPatch,
  ProfileStatusPatch,
} from '../types'
import { useAuth } from './useAuth'
import { useCouple } from './useCouple'
import { useRealtime, type RealtimeChange } from './useRealtime'

interface CoupleCacheShape {
  couple: Couple
  partner: Profile | null
}

export function useCoupleProfiles() {
  const { user, profile: authProfile, refreshProfile } = useAuth()
  const coupleQuery = useCouple()
  const queryClient = useQueryClient()

  const [optimisticMyPatch, setOptimisticMyPatch] = useState<Partial<Profile>>({})
  const [optimisticCouplePatch, setOptimisticCouplePatch] = useState<Partial<Couple>>({})
  const [isSavingStatus, setIsSavingStatus] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [isSavingCouple, setIsSavingCouple] = useState(false)

  const coupleId = authProfile?.couple_id ?? coupleQuery.data?.couple.id ?? undefined
  const userId = user?.id
  const coupleQueryKey = useMemo(
    () => ['couple', authProfile?.couple_id, userId] as const,
    [authProfile?.couple_id, userId],
  )

  // Clear local optimistic overlays once fresh server state arrives
  useEffect(() => {
    setOptimisticMyPatch({})
  }, [authProfile?.updated_at, authProfile?.status_updated_at])

  useEffect(() => {
    setOptimisticCouplePatch({})
  }, [coupleQuery.data?.couple.couple_mood_updated_at, coupleQuery.data?.couple.anniversary_date, coupleQuery.data?.couple.couple_name])

  // Auto-sync browser timezone once per session if user profile is still on default 'UTC' while browser differs
  const timezoneSyncedRef = useRef(false)
  useEffect(() => {
    if (!userId || !authProfile || timezoneSyncedRef.current) return
    timezoneSyncedRef.current = true
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (detected && detected !== 'UTC' && authProfile.timezone === 'UTC') {
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: detected })
        void getSupabaseClient()
          .from('profiles')
          .update({ timezone: detected })
          .eq('id', userId)
          .then(({ error }) => {
            if (!error) void refreshProfile().catch(() => undefined)
          })
      } catch {
        // Ignore invalid browser timezone strings
      }
    }
  }, [userId, authProfile, refreshProfile])

  // Realtime listener for both partnerProfile & myProfile updates
  const onProfilesChange = useCallback(
    (change: RealtimeChange) => {
      const changedId = typeof change.new?.id === 'string' ? change.new.id : null
      if (!changedId) return

      if (changedId === userId) {
        void refreshProfile().catch(() => undefined)
        return
      }

      // Immediately patch partner in React Query cache for zero-latency live updates
      queryClient.setQueryData<CoupleCacheShape | null>(coupleQueryKey, (prev) => {
        if (!prev) return prev
        const mergedPartner = prev.partner
          ? ({ ...prev.partner, ...(change.new as Partial<Profile>) } as Profile)
          : (change.new as unknown as Profile)
        return { ...prev, partner: mergedPartner }
      })
      void queryClient.invalidateQueries({ queryKey: ['couple'] })
    },
    [userId, refreshProfile, queryClient, coupleQueryKey],
  )

  // Realtime listener for shared couple record (couple_mood, couple_name, anniversary_date)
  const onCouplesChange = useCallback(
    (change: RealtimeChange) => {
      if (change.new && Object.keys(change.new).length > 0) {
        queryClient.setQueryData<CoupleCacheShape | null>(coupleQueryKey, (prev) => {
          if (!prev) return prev
          return {
            ...prev,
            couple: { ...prev.couple, ...(change.new as Partial<Couple>) },
          }
        })
      }
      void queryClient.invalidateQueries({ queryKey: ['couple'] })
    },
    [queryClient, coupleQueryKey],
  )

  const profilesFilter = coupleId
    ? `couple_id=eq.${coupleId}`
    : userId
      ? `id=eq.${userId}`
      : undefined

  useRealtime('profiles', Boolean(userId && profilesFilter), onProfilesChange, profilesFilter)
  useRealtime(
    'couples',
    Boolean(coupleId),
    onCouplesChange,
    coupleId ? `id=eq.${coupleId}` : undefined,
  )

  const myProfile = useMemo<Profile | null>(() => {
    if (!authProfile) return null
    return { ...authProfile, ...optimisticMyPatch }
  }, [authProfile, optimisticMyPatch])

  const partnerProfile = coupleQuery.data?.partner ?? null

  const couple = useMemo<Couple | null>(() => {
    if (!coupleQuery.data?.couple) return null
    return { ...coupleQuery.data.couple, ...optimisticCouplePatch }
  }, [coupleQuery.data?.couple, optimisticCouplePatch])

  const updateMyStatus = useCallback(
    async (patch: ProfileStatusPatch): Promise<void> => {
      if (!userId) throw new Error('You must be signed in to update your status.')
      const nowIso = new Date().toISOString()
      const payload = {
        ...patch,
        status_updated_at: nowIso,
      }

      setOptimisticMyPatch((prev) => ({ ...prev, ...payload }))
      setIsSavingStatus(true)

      try {
        const { error } = await getSupabaseClient()
          .from('profiles')
          .update(payload)
          .eq('id', userId)
        if (error) {
          console.error('[useCoupleProfiles] updateMyStatus failed:', error)
          throw new Error(error.message || 'Unable to save your status.')
        }
        await refreshProfile()
      } catch (err) {
        setOptimisticMyPatch({})
        throw err
      } finally {
        setIsSavingStatus(false)
      }
    },
    [userId, refreshProfile],
  )

  const updateMyProfile = useCallback(
    async (patch: ProfileDetailsPatch): Promise<void> => {
      if (!userId) throw new Error('You must be signed in to update your profile.')
      setOptimisticMyPatch((prev) => ({ ...prev, ...patch }))
      setIsSavingProfile(true)

      try {
        const { error } = await getSupabaseClient()
          .from('profiles')
          .update(patch)
          .eq('id', userId)
        if (error) {
          console.error('[useCoupleProfiles] updateMyProfile failed:', error)
          throw new Error(error.message || 'Unable to save your profile.')
        }
        await refreshProfile()
      } catch (err) {
        setOptimisticMyPatch({})
        throw err
      } finally {
        setIsSavingProfile(false)
      }
    },
    [userId, refreshProfile],
  )

  const updateCoupleMood = useCallback(
    async ({ couple_mood, couple_mood_note }: CoupleMoodPatch): Promise<void> => {
      if (!userId || !coupleId) {
        throw new Error('Pair with your partner first to set a shared couple mood.')
      }
      const nowIso = new Date().toISOString()
      const payload = {
        couple_mood,
        couple_mood_note: couple_mood_note?.trim() ? couple_mood_note.trim() : null,
        couple_mood_updated_by: userId,
        couple_mood_updated_at: nowIso,
      }

      setOptimisticCouplePatch((prev) => ({ ...prev, ...payload }))
      setIsSavingCouple(true)

      try {
        const { error } = await getSupabaseClient()
          .from('couples')
          .update(payload)
          .eq('id', coupleId)
        if (error) {
          console.error('[useCoupleProfiles] updateCoupleMood failed:', error)
          throw new Error(error.message || 'Unable to update shared mood.')
        }
        await queryClient.invalidateQueries({ queryKey: ['couple'] })
      } catch (err) {
        setOptimisticCouplePatch({})
        throw err
      } finally {
        setIsSavingCouple(false)
      }
    },
    [userId, coupleId, queryClient],
  )

  const updateCoupleDetails = useCallback(
    async (patch: CoupleDetailsPatch): Promise<void> => {
      if (!userId || !coupleId) {
        throw new Error('Pair with your partner first to edit couple details.')
      }
      const payload = {
        ...(patch.couple_name !== undefined
          ? { couple_name: patch.couple_name?.trim() ? patch.couple_name.trim() : null }
          : {}),
        ...(patch.anniversary_date !== undefined
          ? { anniversary_date: patch.anniversary_date || null }
          : {}),
      }

      setOptimisticCouplePatch((prev) => ({ ...prev, ...payload }))
      setIsSavingCouple(true)

      try {
        const { error } = await getSupabaseClient()
          .from('couples')
          .update(payload)
          .eq('id', coupleId)
        if (error) {
          console.error('[useCoupleProfiles] updateCoupleDetails failed:', error)
          throw new Error(error.message || 'Unable to save couple details.')
        }
        await queryClient.invalidateQueries({ queryKey: ['couple'] })
      } catch (err) {
        setOptimisticCouplePatch({})
        throw err
      } finally {
        setIsSavingCouple(false)
      }
    },
    [userId, coupleId, queryClient],
  )

  return {
    myProfile,
    partnerProfile,
    couple,
    isPaired: Boolean(couple && partnerProfile),
    isLoading: coupleQuery.isLoading,
    error: coupleQuery.error,
    isSavingStatus,
    isSavingProfile,
    isSavingCouple,
    updateMyStatus,
    updateMyProfile,
    updateCoupleMood,
    updateCoupleDetails,
  }
}
