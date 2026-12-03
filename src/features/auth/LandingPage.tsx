import { ArrowRight, Heart, MoonStar, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'

export function LandingPage() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-app px-6 pb-10 pt-[max(env(safe-area-inset-top),2rem)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-12 h-64 w-64 rounded-full bg-rose/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -left-20 h-72 w-72 rounded-full bg-sage/20 blur-3xl" />
      <header className="relative mx-auto flex w-full max-w-5xl items-center gap-2 text-accent">
        <Heart className="h-6 w-6 fill-current" />
        <span className="font-display text-xl font-bold tracking-tight text-ink dark:text-warm-100">us</span>
      </header>
      <section className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center py-16 text-center md:grid md:grid-cols-2 md:gap-16 md:text-left">
        <div className="max-w-xl">
          <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-[2rem] bg-card text-accent shadow-cozy md:mx-0">
            <Heart className="h-9 w-9 fill-current" />
          </div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-xs font-semibold tracking-wide text-accent shadow-sm">
            <Sparkles className="h-4 w-4" /> a little closer, every day
          </p>
          <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-ink dark:text-warm-100 sm:text-6xl">
            Your own little corner of the world.
          </h1>
          <p className="mx-auto mt-5 max-w-md text-base leading-7 text-muted md:mx-0">
            A cozy shared space for the tiny moments, thoughtful check-ins, and memories that make the miles feel smaller.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row md:justify-start">
            <Link className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-6 py-3 font-semibold text-white shadow-sm transition hover:brightness-95" to="/signup">
              Create your space <ArrowRight className="h-4 w-4" />
            </Link>
            <Link className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-card px-6 py-3 font-semibold text-ink shadow-sm ring-1 ring-black/5 transition hover:bg-white dark:text-warm-100 dark:ring-white/10 dark:hover:bg-white/10" to="/login">
              Log in
            </Link>
          </div>
        </div>
        <div className="mt-14 w-full max-w-sm md:mt-0 md:justify-self-center">
          <div className="rotate-[-2deg] rounded-[2rem] border border-black/5 bg-card p-5 text-left shadow-cozy dark:border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink dark:text-warm-100">A note for today</span>
              <MoonStar className="h-5 w-5 text-terracotta" />
            </div>
            <div className="my-5 rounded-2xl bg-app p-5">
              <p className="font-display text-2xl leading-snug text-ink dark:text-warm-100">Even from far away, you’re my favorite place to land.</p>
              <p className="mt-4 text-xs font-medium text-muted">a little reminder · just for us</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-rose/20 text-terracotta">♡</span>
              <span>Sent with a little love</span>
            </div>
          </div>
        </div>
      </section>
      <footer className="relative py-2 text-center text-xs text-muted">Made for the little moments between visits.</footer>
    </main>
  )
}
