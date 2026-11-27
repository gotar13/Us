import { CalendarHeart, Camera, MapPinned, MessageCircleHeart } from 'lucide-react'
import { Card } from '../../components/ui/Card'

const ideas = [
  { icon: CalendarHeart, title: 'Countdowns & milestones', detail: 'Keep the next hello and your favorite dates close.' },
  { icon: Camera, title: 'Your Polaroid wall', detail: 'A soft place for snapshots from near and far.' },
  { icon: MapPinned, title: 'Places on your map', detail: 'Pin the places that belong to your story.' },
  { icon: MessageCircleHeart, title: 'Inside jokes & time capsules', detail: 'Little things only the two of you understand.' },
]

export function MemoriesPage() {
  return (
    <>
      <Card className="bg-gradient-to-br from-sage/15 to-card">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-sage">A story in the making</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink dark:text-warm-100">Every little thing adds up.</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Your shared memories will have a home here.</p>
      </Card>
      {ideas.map(({ icon: Icon, title, detail }) => (
        <Card className="flex items-start gap-4" key={title}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sage/15 text-sage"><Icon className="h-5 w-5" /></span>
          <div><h3 className="font-semibold text-ink dark:text-warm-100">{title}</h3><p className="mt-1 text-sm leading-5 text-muted">{detail}</p></div>
        </Card>
      ))}
    </>
  )
}
