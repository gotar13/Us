import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Profile } from '../lib/database.types'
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
  const [authLoading, setAuthLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const refreshProfile = useCallback(async () => {
    if (!session?.user.id || !isSupabaseConfigured) {
      throw new Error('You must be signed in to refresh your profile.')
    }

    try {
      const nextProfile = await loadProfile(session.user.id)
      setProfile(nextProfile)
      setError(null)
      return nextProfile
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      throw profileError
    }
  }, [session?.user.id])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false)
      setError('Supabase is not configured. Copy .env.example to .env and add your project credentials.')
      return
    }

    const supabase = getSupabaseClient()
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (active) {
        setSession(nextSession)
        setError(null)
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
          setProfileLoading(Boolean(nextSession))
        } else if (event === 'SIGNED_OUT') {
          setProfile(null)
          setProfileLoading(false)
        }
      }
    })

    void (async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession()
        if (!active) return
        if (sessionError) throw sessionError
        setSession(data.session)
        setProfileLoading(Boolean(data.session))
      } catch (sessionError) {
        if (active) {
          setSession(null)
          setProfileLoading(false)
          setError(sessionError instanceof Error ? sessionError.message : 'Unable to read your session.')
        }
      } finally {
        if (active) setAuthLoading(false)
      }
    })()

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session?.user.id || !isSupabaseConfigured) {
      setProfile(null)
      setProfileLoading(false)
      return
    }

    let active = true
    setProfileLoading(true)
    void (async () => {
      try {
        const data = await loadProfile(session.user.id)
        if (!active) return
        setProfile(data)
        setError(null)
      } catch (profileError) {
        if (!active) return
        setProfile(null)
        setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      } finally {
        if (active) setProfileLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [session?.user.id])

  const loading = authLoading || profileLoading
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
