import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

function LoadingView() {
  return <div className="grid min-h-dvh place-items-center text-sm text-muted">Finding your little corner…</div>
}

export function AuthGuard({ children, requireCouple = false, allowIncompleteProfile = false }: {
  children: ReactNode
  requireCouple?: boolean
  allowIncompleteProfile?: boolean
}) {
  const { user, profile, loading, error } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingView />
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />
  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="max-w-md rounded-3xl bg-card p-6 text-center shadow-cozy">
          <h1 className="font-display text-xl font-semibold">We couldn’t load your space</h1>
          <p className="mt-2 text-sm text-muted">{error}</p>
        </div>
      </div>
    )
  }
  if (!profile) return <LoadingView />
  if (!allowIncompleteProfile && (!profile.username || !profile.display_name.trim())) return <Navigate replace to="/setup" />
  if (requireCouple && !profile.couple_id) return <Navigate replace to="/pair" />
  return children
}

export function GuestGuard({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth()
  if (loading) return <LoadingView />
  if (user) {
    if (!profile) return <LoadingView />
    if (!profile.username || !profile.display_name.trim()) return <Navigate replace to="/setup" />
    return <Navigate replace to={profile.couple_id ? '/app/home' : '/pair'} />
  }
  return children
}
