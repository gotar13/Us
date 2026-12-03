import { Outlet, useLocation } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { TopBar } from './TopBar'

export function AppShell() {
  const location = useLocation()
  const page = location.pathname.split('/')[2] ?? 'home'
  return (
    <div className="min-h-dvh overflow-x-clip bg-app text-ink dark:text-warm-100">
      <div className="mx-auto min-h-dvh w-full max-w-2xl bg-app">
        <TopBar page={page} />
        <main className="space-y-5 px-4 pb-32">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
