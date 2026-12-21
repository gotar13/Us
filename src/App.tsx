import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { AuthGuard, GuestGuard } from './components/layout/AuthGuard'
import { useCouple } from './hooks/useCouple'
import { useAuth } from './hooks/useAuth'
import { DailyPage } from './features/daily/DailyPage'
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage'
import { LandingPage } from './features/auth/LandingPage'
import { LoginPage } from './features/auth/LoginPage'
import { ProfileSetupPage } from './features/auth/ProfileSetupPage'
import { ResetPasswordPage } from './features/auth/ResetPasswordPage'
import { SignupPage } from './features/auth/SignupPage'
import { PartnerLobby } from './features/pairing/PartnerLobby'
import { GamesPage } from './features/games/GamesPage'
import { MemoriesPage } from './features/memories/MemoriesPage'
import { RelationshipPage } from './features/relationship/RelationshipPage'
import { ProfileSettingsPage } from './features/settings/ProfileSettingsPage'

const GameLobby = lazy(() =>
  import('./features/games/little-games/GameLobby').then((m) => ({ default: m.GameLobby })),
)
const ActiveGamePage = lazy(() =>
  import('./features/games/little-games/ActiveGamePage').then((m) => ({
    default: m.ActiveGamePage,
  })),
)
const KnowMePage = lazy(() =>
  import('./features/games/know-me/KnowMePage').then((m) => ({ default: m.KnowMePage })),
)
const WatchPartyPage = lazy(() =>
  import('./features/games/watch-party/WatchPartyPage').then((m) => ({
    default: m.WatchPartyPage,
  })),
)
const RoulettePage = lazy(() =>
  import('./features/games/roulette/RoulettePage').then((m) => ({ default: m.RoulettePage })),
)

function GamesRouteLoader() {
  return (
    <div className="grid min-h-[40dvh] place-items-center text-sm text-muted">
      Setting up your game table…
    </div>
  )
}

function PairedGuard() {
  const { profile } = useAuth()
  const couple = useCouple()
  const location = useLocation()
  const isProfileRoute =
    location.pathname === '/app/us' || location.pathname.startsWith('/app/us/')

  if (isProfileRoute && (!profile?.couple_id || (!couple.isLoading && !couple.data?.partner))) {
    return <AppShell />
  }
  if (!profile?.couple_id) return <Navigate replace to="/pair" />
  if (couple.isLoading) return <div className="grid min-h-dvh place-items-center text-sm text-muted">Finding your person…</div>
  if (couple.error) return <div className="grid min-h-dvh place-items-center p-6 text-sm text-red-800">{couple.error.message}</div>
  if (!couple.data?.partner) return <Navigate replace to="/pair" />
  return <AppShell />
}

function PairingGuard() {
  const { profile } = useAuth()
  const couple = useCouple()
  if (profile?.couple_id && couple.data?.partner) return <Navigate replace to="/app/home" />
  return <PartnerLobby />
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<GuestGuard><LandingPage /></GuestGuard>} />
      <Route path="/login" element={<GuestGuard><LoginPage /></GuestGuard>} />
      <Route path="/signup" element={<GuestGuard><SignupPage /></GuestGuard>} />
      <Route path="/forgot-password" element={<GuestGuard><ForgotPasswordPage /></GuestGuard>} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup" element={<AuthGuard allowIncompleteProfile><ProfileSetupPage /></AuthGuard>} />
      <Route path="/pair" element={<AuthGuard><PairingGuard /></AuthGuard>} />
      <Route path="/app" element={<AuthGuard><PairedGuard /></AuthGuard>}>
        <Route index element={<Navigate replace to="home" />} />
        <Route path="home" element={<DailyPage />} />
        <Route path="games" element={<GamesPage />} />
        <Route
          path="games/little-games"
          element={
            <Suspense fallback={<GamesRouteLoader />}>
              <GameLobby />
            </Suspense>
          }
        />
        <Route
          path="games/little-games/:sessionId"
          element={
            <Suspense fallback={<GamesRouteLoader />}>
              <ActiveGamePage />
            </Suspense>
          }
        />
        <Route
          path="games/know-me"
          element={
            <Suspense fallback={<GamesRouteLoader />}>
              <KnowMePage />
            </Suspense>
          }
        />
        <Route
          path="games/watch-party"
          element={
            <Suspense fallback={<GamesRouteLoader />}>
              <WatchPartyPage />
            </Suspense>
          }
        />
        <Route
          path="games/roulette"
          element={
            <Suspense fallback={<GamesRouteLoader />}>
              <RoulettePage />
            </Suspense>
          }
        />
        <Route path="memories" element={<MemoriesPage />} />
        <Route path="us" element={<RelationshipPage />} />
        <Route path="us/settings" element={<ProfileSettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  )
}
