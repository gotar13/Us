import { Heart, Sparkles } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'

const headings: Record<string, string> = {
  home: 'A little closer',
  games: 'Play together',
  memories: 'Your story',
  us: 'Your shared space',
}

export function TopBar({ page }: { page: string }) {
  const { profile } = useAuth()
  const { data } = useCouple()
  const greetingName = profile?.display_name.split(' ')[0] || 'love'

  return (
    <header className="flex items-center justify-between gap-3 px-4 pb-4 pt-[max(env(safe-area-inset-top),1.25rem)] sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
          <Sparkles className="h-3.5 w-3.5 shrink-0" /> just for two
        </p>
        <h1 className="mt-1 truncate font-display text-2xl font-semibold text-ink dark:text-warm-100">{headings[page] ?? 'Us'}</h1>
        <p className="mt-0.5 truncate text-sm text-muted">Hi, {greetingName} <span aria-hidden="true">♡</span></p>
      </div>
      <div aria-label={data?.partner?.display_name ? `With ${data.partner.display_name}` : 'Your private space'} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
        <Heart className="h-5 w-5 fill-current" />
      </div>
    </header>
  )
}
