import { CalendarDays, HandHeart, MessageCircleHeart } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { ProfileSettingsPage } from '../settings/ProfileSettingsPage'

const ideas = [
  { icon: CalendarDays, title: 'A weekly check-in', detail: 'Make room for how you’re really doing, together.' },
  { icon: HandHeart, title: 'Gratitude jar', detail: 'Save the small things you appreciate about each other.' },
  { icon: MessageCircleHeart, title: 'Talk in your own way', detail: 'Gentle prompts and love-language cards for closer conversations.' },
]

export function RelationshipPage() {
  return (
    <>
      <Card className="bg-gradient-to-br from-terracotta/15 to-card">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Us, at your pace</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink dark:text-warm-100">A little space to feel heard.</h2>
        <p className="mt-2 text-sm leading-6 text-muted">The best tools are the ones that make space for both of you.</p>
      </Card>
      {ideas.map(({ icon: Icon, title, detail }) => (
        <Card className="flex items-start gap-4" key={title}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose/20 text-terracotta"><Icon className="h-5 w-5" /></span>
          <div><h3 className="font-semibold text-ink dark:text-warm-100">{title}</h3><p className="mt-1 text-sm leading-5 text-muted">{detail}</p></div>
        </Card>
      ))}
      <ProfileSettingsPage />
    </>
  )
}
