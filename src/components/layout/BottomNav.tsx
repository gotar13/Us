import { Gamepad2, Heart, House, UsersRound } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const items = [
  { to: '/app/home', label: 'Home', icon: House },
  { to: '/app/games', label: 'Games', icon: Gamepad2 },
  { to: '/app/memories', label: 'Memories', icon: Heart },
  { to: '/app/us', label: 'Us', icon: UsersRound },
]

export function BottomNav() {
  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-2xl border-t border-black/5 bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(70,50,35,0.06)] backdrop-blur dark:border-white/5">
      <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1">
        {items.map(({ to, label, icon: Icon }) => (
          <li className="min-w-0" key={to}>
            <NavLink
              className={({ isActive }) => `flex w-full min-w-0 flex-col items-center gap-1 rounded-2xl px-1.5 py-1.5 text-[0.68rem] font-semibold transition sm:px-3 ${isActive ? 'text-accent' : 'text-muted hover:text-ink dark:hover:text-warm-100'}`}
              to={to}
            >
              {({ isActive }) => (
                <>
                  <Icon aria-hidden="true" className={`h-5 w-5 ${isActive ? 'fill-accent/10' : ''}`} strokeWidth={isActive ? 2.4 : 1.8} />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
