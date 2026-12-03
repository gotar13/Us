import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CalendarHeart, Camera, MapPinned, MessageCircleHeart } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { CountdownsSection } from './CountdownsSection'
import { JokesAndCapsulesSection } from './JokesAndCapsulesSection'
import { PlacesMapSection } from './PlacesMapSection'
import { PolaroidWallSection } from './PolaroidWallSection'
import {
  useInsideJokes,
  useMemoriesRealtime,
  useMemoryPlaces,
  useMilestones,
  usePolaroids,
  useTimeCapsules,
} from './useMemories'
import { getCountdownParts } from './utils'

type MemoriesTab = 'countdowns' | 'polaroids' | 'map' | 'vault'

const VALID_TABS: MemoriesTab[] = ['countdowns', 'polaroids', 'map', 'vault']

export function MemoriesPage() {
  const { user } = useAuth()
  const coupleQuery = useCouple()
  const [searchParams, setSearchParams] = useSearchParams()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const rawTab = searchParams.get('tab') as MemoriesTab | null
  const activeTab: MemoriesTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'countdowns'

  const milestonesQuery = useMilestones(coupleId)
  const polaroidsQuery = usePolaroids(coupleId, couple?.media_encryption_key)
  const placesQuery = useMemoryPlaces(coupleId)
  const jokesQuery = useInsideJokes(coupleId)
  const capsulesQuery = useTimeCapsules(coupleId)

  useMemoriesRealtime(coupleId)

  const milestones = milestonesQuery.data ?? []
  const polaroids = polaroidsQuery.data ?? []
  const places = placesQuery.data ?? []
  const jokes = jokesQuery.data ?? []
  const capsules = capsulesQuery.data ?? []

  const readyCapsulesCount = useMemo(() => {
    const now = Date.now()
    return capsules.filter((c) => !c.opened_at && new Date(c.unlock_at).getTime() <= now).length
  }, [capsules])

  const reunionDaysLeft = useMemo(() => {
    if (!couple?.next_reunion_at) return null
    const parts = getCountdownParts(couple.next_reunion_at)
    return parts.isPast ? null : parts.days
  }, [couple?.next_reunion_at])

  const tabs = [
    {
      key: 'countdowns' as const,
      label: 'Countdowns',
      shortLabel: 'Dates',
      icon: CalendarHeart,
      count: milestones.length + (couple?.next_reunion_at ? 1 : 0) + (couple?.anniversary_date ? 1 : 0),
      hasAlert: false,
    },
    {
      key: 'polaroids' as const,
      label: 'Polaroids',
      shortLabel: 'Polaroids',
      icon: Camera,
      count: polaroids.length,
      hasAlert: false,
    },
    {
      key: 'map' as const,
      label: 'Map',
      shortLabel: 'Map',
      icon: MapPinned,
      count: places.length,
      hasAlert: false,
    },
    {
      key: 'vault' as const,
      label: 'Jokes & Capsules',
      shortLabel: 'Vault',
      icon: MessageCircleHeart,
      count: jokes.length + capsules.length,
      hasAlert: readyCapsulesCount > 0,
    },
  ]

  function selectTab(tab: MemoriesTab) {
    setSearchParams({ tab }, { replace: true })
  }

  if (!couple || !user) {
    return (
      <Card className="bg-gradient-to-br from-sage/15 to-card">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-sage">A story in the making</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink dark:text-warm-100">
          Loading your shared memories…
        </h2>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <Card className="bg-gradient-to-br from-sage/15 via-card to-rose/10">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-sage">A story in the making</p>
        <h2 className="mt-1.5 font-display text-2xl font-semibold text-ink dark:text-warm-100">
          Every little thing adds up.
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Keep your countdowns, Polaroids, favorite places, inside jokes, and sealed letters in one quiet place.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {reunionDaysLeft !== null && (
            <button
              className="rounded-full bg-terracotta/15 px-3 py-1 text-xs font-semibold text-terracotta transition hover:bg-terracotta/25"
              onClick={() => selectTab('countdowns')}
              type="button"
            >
              {reunionDaysLeft === 0
                ? 'Next hello today ♡'
                : `${reunionDaysLeft} ${reunionDaysLeft === 1 ? 'day' : 'days'} until next hello`}
            </button>
          )}
          <span className="rounded-full bg-card/80 px-3 py-1 text-xs font-medium text-muted ring-1 ring-black/5 dark:bg-white/5 dark:ring-white/10">
            {polaroids.length} {polaroids.length === 1 ? 'Polaroid' : 'Polaroids'}
          </span>
          <span className="rounded-full bg-card/80 px-3 py-1 text-xs font-medium text-muted ring-1 ring-black/5 dark:bg-white/5 dark:ring-white/10">
            {places.length} {places.length === 1 ? 'place' : 'places'} pinned
          </span>
          {readyCapsulesCount > 0 && (
            <button
              className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:brightness-95"
              onClick={() => selectTab('vault')}
              type="button"
            >
              {readyCapsulesCount} {readyCapsulesCount === 1 ? 'capsule' : 'capsules'} ready to open ♡
            </button>
          )}
        </div>
      </Card>

      {/* Section Switcher */}
      <nav aria-label="Memories sections" className="grid grid-cols-4 gap-1.5 sm:gap-2" role="tablist">
        {tabs.map(({ key, shortLabel, label, icon: Icon, count, hasAlert }) => {
          const isActive = activeTab === key
          return (
            <button
              aria-label={label}
              aria-selected={isActive}
              className={`relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2.5 text-[11px] font-semibold transition sm:px-2 sm:py-3 sm:text-xs ${
                isActive
                  ? 'bg-accent text-white shadow-cozy'
                  : 'bg-card text-muted shadow-cozy ring-1 ring-black/5 hover:text-ink dark:ring-white/5 dark:hover:text-warm-100'
              }`}
              key={key}
              onClick={() => selectTab(key)}
              role="tab"
              type="button"
            >
              {hasAlert && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-2 w-2 rounded-full bg-terracotta ring-2 ring-white dark:ring-plum sm:right-2.5 sm:top-2.5"
                />
              )}
              <Icon className="h-4 w-4 shrink-0" />
              <span className="max-w-full truncate">{shortLabel}</span>
              <span
                className={`text-[10px] font-medium ${
                  isActive ? 'text-white/80' : 'text-muted/80'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </nav>

      {/* Active Section */}
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        initial={{ opacity: 0, y: 6 }}
        key={activeTab}
        transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        {activeTab === 'countdowns' && (
          <CountdownsSection
            capsules={capsules}
            couple={couple}
            error={milestonesQuery.error}
            isLoading={milestonesQuery.isLoading}
            milestones={milestones}
            partnerName={partner?.display_name}
            userId={user.id}
          />
        )}

        {activeTab === 'polaroids' && (
          <PolaroidWallSection
            coupleId={couple.id}
            error={polaroidsQuery.error}
            isLoading={polaroidsQuery.isLoading}
            mediaEncryptionKey={couple.media_encryption_key}
            partnerName={partner?.display_name}
            polaroids={polaroids}
            userId={user.id}
          />
        )}

        {activeTab === 'map' && (
          <PlacesMapSection
            coupleId={couple.id}
            error={placesQuery.error}
            isLoading={placesQuery.isLoading}
            partnerName={partner?.display_name}
            places={places}
            userId={user.id}
          />
        )}

        {activeTab === 'vault' && (
          <JokesAndCapsulesSection
            capsules={capsules}
            capsulesError={capsulesQuery.error}
            capsulesLoading={capsulesQuery.isLoading}
            coupleId={couple.id}
            jokes={jokes}
            jokesError={jokesQuery.error}
            jokesLoading={jokesQuery.isLoading}
            partnerName={partner?.display_name}
            userId={user.id}
          />
        )}
      </motion.div>
    </div>
  )
}
