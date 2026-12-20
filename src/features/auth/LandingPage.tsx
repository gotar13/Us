import {
  ArrowRight,
  Camera,
  CalendarDays,
  Gamepad2,
  Heart,
  MapPin,
  MessageCircle,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const features = [
  {
    icon: MessageCircle,
    title: 'Little check-ins',
    description: 'Send a thought, a mood, or a gentle nudge whenever you’re thinking of them.',
    color: 'bg-rose/20 text-terracotta',
  },
  {
    icon: Camera,
    title: 'A life in moments',
    description: 'Keep your favorite photos, places, jokes, and someday plans in one shared home.',
    color: 'bg-sage/20 text-sage',
  },
  {
    icon: Gamepad2,
    title: 'Play a little',
    description: 'Make the in-between feel closer with small games made for the two of you.',
    color: 'bg-amber-100 text-amber-800 dark:bg-amber-200/10 dark:text-amber-200',
  },
]

export function LandingPage() {
  return (
    <main className="relative isolate min-h-dvh overflow-hidden bg-app text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-28 -z-10 h-96 w-96 rounded-full bg-rose/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-36 top-[30rem] -z-10 h-96 w-96 rounded-full bg-sage/20 blur-3xl" />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1.25rem)] sm:px-8">
        <Link aria-label="Us home" className="group inline-flex items-center gap-2.5" to="/">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent text-white shadow-cozy transition-transform group-hover:rotate-[-8deg]">
            <Heart aria-hidden="true" className="h-5 w-5 fill-current" />
          </span>
          <span className="font-display text-2xl font-bold tracking-tight text-ink dark:text-warm-100">us</span>
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-5">
          <span className="hidden text-sm text-muted sm:inline">Already have a space?</span>
          <Link
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-card dark:text-warm-100"
            to="/login"
          >
            Log in
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 md:grid-cols-[1.02fr_0.98fr] md:gap-8 md:pb-28 md:pt-24">
        <div className="relative z-10 mx-auto max-w-xl text-center md:mx-0 md:text-left">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent/15 bg-card/80 px-4 py-2 text-xs font-semibold tracking-wide text-accent shadow-sm backdrop-blur">
            <Sparkles aria-hidden="true" className="h-4 w-4" />
            A shared space, just for two
          </p>
          <h1 className="font-display text-5xl font-semibold leading-[1.03] tracking-[-0.045em] text-ink dark:text-warm-100 sm:text-6xl lg:text-7xl">
            Love lives in
            <span className="mt-1 block text-accent">the little things.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-lg text-base leading-7 text-muted sm:text-lg sm:leading-8 md:mx-0">
            A cozy corner for the notes, memories, inside jokes, and ordinary moments that make your relationship yours.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:justify-start">
            <Link
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(189,112,93,0.24)] transition hover:-translate-y-0.5 hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              to="/signup"
            >
              Create your space <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              className="inline-flex min-h-14 items-center justify-center rounded-2xl border border-black/5 bg-card/80 px-6 py-3.5 text-sm font-semibold text-ink shadow-sm transition hover:-translate-y-0.5 hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-white/10 dark:text-warm-100"
              to="/login"
            >
              We already have one
            </Link>
          </div>
          <div className="mt-6 flex items-center justify-center gap-2 text-xs font-medium text-muted md:justify-start">
            <span className="flex -space-x-2" aria-hidden="true">
              <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-app bg-rose/30 text-[10px] text-terracotta">♡</span>
              <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-app bg-sage/30 text-[10px] text-sage">♡</span>
            </span>
            Made for two people, wherever life takes you.
          </div>
        </div>

        <div
          aria-label="A preview of the shared Us home screen, with a daily note, memory cards, and a message"
          className="relative mx-auto w-full max-w-[28rem] md:justify-self-end"
          role="img"
        >
          <div aria-hidden="true" className="absolute -inset-5 rounded-[3rem] bg-gradient-to-br from-rose/25 via-transparent to-sage/25 blur-2xl" />
          <div className="relative rounded-[2.25rem] border border-black/[0.06] bg-card/90 p-3 shadow-[0_30px_90px_rgba(89,66,49,0.16)] backdrop-blur dark:border-white/10 sm:rotate-[2deg] sm:p-4">
            <div className="rounded-[1.75rem] bg-app p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted">YOUR SHARED SPACE</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-ink dark:text-warm-100">A little hello</p>
                </div>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rose/20 text-accent">
                  <Heart aria-hidden="true" className="h-5 w-5 fill-current" />
                </span>
              </div>

              <div className="mt-6 rounded-3xl bg-card p-5 shadow-cozy">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-rose/25 font-display text-lg text-terracotta">A</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink dark:text-warm-100">A note for you</p>
                    <p className="mt-0.5 text-xs text-muted">just now · from your person</p>
                  </div>
                  <Heart aria-hidden="true" className="h-4 w-4 fill-current text-accent" />
                </div>
                <p className="mt-4 font-display text-xl leading-snug text-ink dark:text-warm-100">
                  “Saw something that made me think of you.”
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs font-medium text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                  A small moment, kept close
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-rose/15 p-4">
                  <CalendarDays aria-hidden="true" className="h-4 w-4 text-terracotta" />
                  <p className="mt-3 text-xs font-semibold text-ink dark:text-warm-100">Next little adventure</p>
                  <p className="mt-1 text-[11px] text-muted">Your plans, together</p>
                </div>
                <div className="rounded-2xl bg-sage/15 p-4">
                  <MapPin aria-hidden="true" className="h-4 w-4 text-sage" />
                  <p className="mt-3 text-xs font-semibold text-ink dark:text-warm-100">Places to remember</p>
                  <p className="mt-1 text-[11px] text-muted">Your map of us</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-black/5 bg-card px-4 py-3 dark:border-white/10">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/10 text-accent">
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                </span>
                <p className="text-xs leading-5 text-muted">
                  <span className="font-semibold text-ink dark:text-warm-100">Today’s thought:</span> What made you smile?
                </p>
                <ArrowRight aria-hidden="true" className="ml-auto h-4 w-4 shrink-0 text-muted" />
              </div>
            </div>
          </div>

          <div aria-hidden="true" className="absolute -left-7 top-16 hidden items-center gap-3 rounded-2xl border border-black/5 bg-card px-4 py-3 shadow-cozy sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose/20 text-terracotta">
              <MessageCircle aria-hidden="true" className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-xs font-semibold text-ink dark:text-warm-100">Thinking of you</span>
              <span className="mt-0.5 block text-[10px] text-muted">a little ping, sent with love</span>
            </span>
          </div>
          <div aria-hidden="true" className="absolute -bottom-5 right-2 hidden items-center gap-2 rounded-2xl border border-black/5 bg-card px-4 py-3 shadow-cozy sm:flex">
            <Camera className="h-4 w-4 text-sage" />
            <span className="text-xs font-semibold text-ink dark:text-warm-100">A memory to keep</span>
            <Heart className="h-3.5 w-3.5 fill-current text-accent" />
          </div>
        </div>
      </section>

      <section aria-labelledby="features-heading" className="border-y border-black/[0.05] bg-card/55 py-16 dark:border-white/[0.06] sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your relationship, in one place</p>
            <h2 id="features-heading" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink dark:text-warm-100 sm:text-4xl">
              Closer is made of little things.
            </h2>
            <p className="mt-4 text-sm leading-6 text-muted sm:text-base">
              Make room for the everyday rituals and shared memories that bring you back to each other.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-3 sm:gap-5">
            {features.map(({ icon: Icon, title, description, color }) => (
              <article
                className="rounded-3xl border border-black/[0.05] bg-card p-6 shadow-[0_8px_24px_rgba(89,66,49,0.04)] transition hover:-translate-y-1 hover:shadow-cozy dark:border-white/[0.07]"
                key={title}
              >
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${color}`}>
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-xl font-semibold text-ink dark:text-warm-100">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-[#493d3a] px-6 py-10 text-center shadow-cozy sm:px-12 sm:py-14">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-rose/25 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-28 -left-12 h-56 w-56 rounded-full bg-sage/25 blur-3xl" />
          <div className="relative mx-auto max-w-2xl">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-rose">
              <Heart aria-hidden="true" className="h-5 w-5 fill-current" />
            </span>
            <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Make a little space for us.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-white/70 sm:text-base">
              Start your shared corner and fill it with the moments that feel like you.
            </p>
            <Link
              className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#493d3a] transition hover:-translate-y-0.5 hover:bg-[#fffaf3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              to="/signup"
            >
              Create your space <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] text-center text-xs text-muted sm:flex-row sm:px-8 sm:text-left">
        <Link aria-label="Us home" className="inline-flex items-center gap-2 font-display text-base font-bold text-ink dark:text-warm-100" to="/">
          <Heart aria-hidden="true" className="h-4 w-4 fill-current text-accent" />
          us
        </Link>
        <p>Made for the little moments between visits — and all the ones in between.</p>
        <Link className="inline-flex items-center gap-1 font-semibold text-accent hover:underline" to="/login">
          Your space <ArrowRight aria-hidden="true" className="h-3 w-3" />
        </Link>
      </footer>
    </main>
  )
}
