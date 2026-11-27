import { Gamepad2, HelpCircle, Popcorn, Shuffle } from 'lucide-react'
import { Card } from '../../components/ui/Card'

const ideas = [
  { icon: Gamepad2, title: 'Little games', detail: 'Turn-based play you can pick up whenever.' },
  { icon: HelpCircle, title: 'How well do you know me?', detail: 'Thoughtful questions, silly answers, no scorekeeping.' },
  { icon: Popcorn, title: 'Watch-party matcher', detail: 'Find something you’ll both want to watch.' },
  { icon: Shuffle, title: 'A little roulette', detail: 'Let fate pick your next shared activity.' },
]

export function GamesPage() {
  return (
    <>
      <Card className="bg-gradient-to-br from-rose/15 to-card">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Made for two</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink dark:text-warm-100">Play, whenever you’re both around.</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Your games can wait for each other, just like you do.</p>
      </Card>
      {ideas.map(({ icon: Icon, title, detail }) => (
        <Card className="flex items-start gap-4" key={title}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent"><Icon className="h-5 w-5" /></span>
          <div><h3 className="font-semibold text-ink dark:text-warm-100">{title}</h3><p className="mt-1 text-sm leading-5 text-muted">{detail}</p></div>
        </Card>
      ))}
    </>
  )
}
