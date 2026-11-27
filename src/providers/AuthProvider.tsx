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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const refreshProfile = useCallback(async () => {
    if (!session?.user.id || !isSupabaseConfigured) {
      throw new Error('You must be signed in to refresh your profile.')
    }

    try {
      const { data, error: profileError } = await getSupabaseClient()
        .from('profiles').select('*').eq('id', session.user.id).single()
      if (profileError) throw profileError
      setProfile(data)
      setError(null)
      return data
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      throw profileError
    }
  }, [session?.user.id])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      setError('Supabase is not configured. Copy .env.example to .env and add your project credentials.')
      return
    }

    const supabase = getSupabaseClient()
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession)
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
        if (active) setError(sessionError instanceof Error ? sessionError.message : 'Unable to read your session.')
      } finally {
        if (active) setLoading(false)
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
      return
    }

    let active = true
    setLoading(true)
    void (async () => {
      try {
        const { data, error: profileError } = await getSupabaseClient()
          .from('profiles').select('*').eq('id', session.user.id).single()
        if (!active) return
        if (profileError) throw profileError
        setProfile(data)
        setError(null)
      } catch (profileError) {
        if (!active) return
        setProfile(null)
        setError(profileError instanceof Error ? profileError.message : 'Unable to load your profile.')
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [session?.user.id])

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
