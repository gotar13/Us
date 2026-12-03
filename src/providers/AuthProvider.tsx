import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Profile } from '../lib/database.types'
import { clearDecryptedMediaCache } from '../lib/mediaCrypto'
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  error: string | null
  refreshProfile: () => Promise<Profile>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

async function loadProfile(userId: string): Promise<Profile> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)
  try {
    const { data, error } = await getSupabaseClient()
      .from('profiles').select('*').eq('id', userId).abortSignal(controller.signal).single()
    if (error) throw error
    return data
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Loading your profile timed out. Check your connection and Supabase settings, then try again.')
    }
    throw error
  } finally {
    window.clearTimeout(timeout)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const userId = session?.user.id ?? null

  const refreshProfile = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      throw new Error('You must be signed in to refresh your profile.')
    }

    try {
      const nextProfile = await loadProfile(userId)
      setProfile(nextProfile)
      setLoadedUserId(userId)
      setError(null)
      return nextProfile
    } catch (profileError) {
      setLoadedUserId(userId)
      setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      throw profileError
    }
  }, [userId])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false)
      setError('Supabase is not configured. Copy .env.example to .env and add your project credentials.')
      return
    }

    const supabase = getSupabaseClient()
    let active = true

    // Safety fallback so a stalled browser storage lock can never keep the splash screen stuck forever
    const authTimeout = window.setTimeout(() => {
      if (active) setAuthLoading(false)
    }, 10000)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      if (event === 'INITIAL_SESSION') {
        setAuthLoading(false)
        window.clearTimeout(authTimeout)
      } else if (event === 'SIGNED_OUT') {
        clearDecryptedMediaCache()
        setProfile(null)
        setLoadedUserId(null)
        setError(null)
      }
    })

    void (async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (!active) return
        if (sessionError) throw sessionError
        setSession(data.session)
      } catch (sessionError) {
        if (active) {
          setSession(null)
          setError(sessionError instanceof Error ? sessionError.message : 'Unable to read your session.')
        }
      } finally {
        window.clearTimeout(authTimeout)
        if (active) setAuthLoading(false)
      }
    })()

    return () => {
      active = false
      window.clearTimeout(authTimeout)
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!userId || !isSupabaseConfigured) {
      setProfile(null)
      setLoadedUserId(null)
      return
    }

    let active = true
    void (async () => {
      try {
        const data = await loadProfile(userId)
        if (!active) return
        setProfile(data)
        setLoadedUserId(userId)
        setError(null)
      } catch (profileError) {
        if (!active) return
        setProfile(null)
        setLoadedUserId(userId)
        setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      }
    })()

    return () => {
      active = false
    }
  }, [userId])

  const profilePending = Boolean(userId && loadedUserId !== userId)
  const loading = authLoading || profilePending

  const value = useMemo<AuthContextValue>(() => ({
    session,
    user: session?.user ?? null,
    profile,
    loading,
    error,
    refreshProfile,
  }), [session, profile, loading, error, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
