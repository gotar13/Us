import { useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Button } from '../ui/Button'
import { useAuth } from '../../hooks/useAuth'
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase'

function LoadingView() {
  return <div className="grid min-h-dvh place-items-center text-sm text-muted">Finding your little corner…</div>
}

function ProfileErrorView({ message, onRetry }: { message: string; onRetry: () => Promise<unknown> | void }) {
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)

  async function retry() {
    setRetrying(true)
    setRetryError(null)
    try {
      await onRetry()
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : 'Retry failed. Please try again.')
    } finally {
      setRetrying(false)
    }
  }

  async function signOut() {
    if (!isSupabaseConfigured) return
    await getSupabaseClient().auth.signOut()
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-app p-6">
      <div className="w-full max-w-md rounded-3xl bg-card p-6 text-center shadow-cozy">
        <h1 className="font-display text-xl font-semibold text-ink dark:text-warm-100">We couldn’t load your space</h1>
        <p className="mt-2 break-words text-sm text-muted">{message}</p>
        {retryError && <p className="mt-3 break-words text-sm text-red-700" role="alert">{retryError}</p>}
        <Button busy={retrying} className="mt-5 w-full" onClick={() => void retry()} type="button">Try again</Button>
        {isSupabaseConfigured && (
          <Button className="mt-2 w-full" onClick={() => void signOut()} type="button" variant="ghost">Sign out</Button>
        )}
      </div>
    </div>
  )
}

export function AuthGuard({ children, requireCouple = false, allowIncompleteProfile = false }: {
  children: ReactNode
  requireCouple?: boolean
  allowIncompleteProfile?: boolean
}) {
  const { user, profile, loading, error, refreshProfile } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingView />
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />
  if (error) return <ProfileErrorView message={error} onRetry={() => void refreshProfile()} />
  if (!profile) {
    return <ProfileErrorView message="Your profile is missing. Check that the Supabase database migration has been applied." onRetry={() => void refreshProfile()} />
  }
  if (!allowIncompleteProfile && (!profile.username || !profile.display_name.trim())) return <Navigate replace to="/setup" />
  if (requireCouple && !profile.couple_id) return <Navigate replace to="/pair" />
  return children
}

export function GuestGuard({ children }: { children: ReactNode }) {
  const { user, profile, loading, error, refreshProfile } = useAuth()
  if (loading) return <LoadingView />
  if (error) {
    return <ProfileErrorView
      message={error}
      onRetry={() => {
        if (user) void refreshProfile()
        else window.location.reload()
      }}
    />
  }
  if (user) {
    if (!profile) {
      return <ProfileErrorView
        message="Your profile is missing. Check that the Supabase database migration has been applied."
        onRetry={() => void refreshProfile()}
      />
    }
    if (!profile.username || !profile.display_name.trim()) return <Navigate replace to="/setup" />
    return <Navigate replace to={profile.couple_id ? '/app/home' : '/pair'} />
  }
  return children
}
