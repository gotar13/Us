import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Compass, Home, LoaderCircle, MapPin, MapPinned, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import type { MemoryPlace, PlaceStatus } from '../../lib/database.types'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import { formatAuthor, formatCalendarDate } from './utils'
import { statusColors, WorldMap } from './WorldMap'

interface PlacesMapSectionProps {
  coupleId: string
  userId: string
  partnerName?: string
  places: MemoryPlace[]
  isLoading: boolean
  error: Error | null
}

interface SearchSuggestion {
  display_name: string
  lat: string
  lon: string
  name?: string
}

const statusOptions: Array<{ key: PlaceStatus; label: string; icon: typeof MapPin }> = [
  { key: 'visited', label: 'Visited', icon: MapPin },
  { key: 'home', label: 'Our cities', icon: Home },
  { key: 'dream', label: 'Someday', icon: Sparkles },
]

export function PlacesMapSection({
  coupleId,
  userId,
  partnerName,
  places,
  isLoading,
  error,
}: PlacesMapSectionProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [filter, setFilter] = useState<'all' | PlaceStatus>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Add / Edit modal
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingPlace, setEditingPlace] = useState<MemoryPlace | null>(null)
  const [name, setName] = useState('')
  const [cityCountry, setCityCountry] = useState('')
  const [status, setStatus] = useState<PlaceStatus>('visited')
  const [visitedOn, setVisitedOn] = useState('')
  const [story, setStory] = useState('')
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: 47.4979,
    longitude: 19.0402,
  })
  const [saving, setSaving] = useState(false)

  // Place search via OpenStreetMap Nominatim
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([])
  const [searchHint, setSearchHint] = useState<string | null>(null)

  // Delete confirmation
  const [deletingPlace, setDeletingPlace] = useState<MemoryPlace | null>(null)
  const [deleting, setDeleting] = useState(false)

  const visiblePlaces = useMemo(
    () => (filter === 'all' ? places : places.filter((p) => p.status === filter)),
    [places, filter],
  )

  const selectedPlace = useMemo(
    () => visiblePlaces.find((p) => p.id === selectedId) ?? null,
    [visiblePlaces, selectedId],
  )

  useEffect(() => {
    if (!editorOpen) return
    const trimmed = searchQuery.trim()
    if (trimmed.length < 2) {
      setSuggestions([])
      setSearchHint(null)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      setSearchHint(null)
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(trimmed)}`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        )
        if (!response.ok) throw new Error('Search unavailable')
        const results = (await response.json()) as SearchSuggestion[]
        setSuggestions(results)
        if (results.length === 0) {
          setSearchHint('No matches found — you can tap directly on the map below to place your pin.')
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSuggestions([])
          setSearchHint('Search is offline right now — tap directly on the map below to drop a pin.')
        }
      } finally {
        setSearching(false)
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [searchQuery, editorOpen])

  function openAddModal() {
    setEditingPlace(null)
    setName('')
    setCityCountry('')
    setStatus('visited')
    setVisitedOn('')
    setStory('')
    setSearchQuery('')
    setSuggestions([])
    setSearchHint(null)
    setCoords({ latitude: 47.4979, longitude: 19.0402 })
    setEditorOpen(true)
  }

  function openEditModal(place: MemoryPlace) {
    setEditingPlace(place)
    setName(place.name)
    setCityCountry(place.city_country ?? '')
    setStatus(place.status)
    setVisitedOn(place.visited_on ?? '')
    setStory(place.story ?? '')
    setSearchQuery('')
    setSuggestions([])
    setSearchHint(null)
    setCoords({ latitude: place.latitude, longitude: place.longitude })
    setEditorOpen(true)
  }

  function pickSuggestion(item: SearchSuggestion) {
    const parts = item.display_name.split(',').map((s) => s.trim())
    const primaryName = item.name || parts[0] || ''
    const rest = parts.length > 1 ? [parts[1], parts[parts.length - 1]].filter(Boolean).join(', ') : ''
    if (!name.trim()) setName(primaryName.slice(0, 120))
    setCityCountry((rest || primaryName).slice(0, 120))
    setCoords({
      latitude: Number(Number(item.lat).toFixed(4)),
      longitude: Number(Number(item.lon).toFixed(4)),
    })
    setSuggestions([])
    setSearchQuery('')
  }

  async function savePlace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        city_country: cityCountry.trim() || null,
        latitude: coords.latitude,
        longitude: coords.longitude,
        status,
        visited_on: visitedOn || null,
        story: story.trim() || null,
      }

      if (editingPlace) {
        const { error: updateError } = await getSupabaseClient()
          .from('memory_places')
          .update(payload)
          .eq('id', editingPlace.id)
        if (updateError) throw updateError
        showToast('Place updated.')
      } else {
        const { data, error: insertError } = await getSupabaseClient()
          .from('memory_places')
          .insert({
            ...payload,
            couple_id: coupleId,
            created_by: userId,
          })
          .select('id')
          .single()
        if (insertError) throw insertError
        if (data?.id) setSelectedId(data.id)
        notifyPartnerPush({
          title: 'New place pinned on your map ♡',
          body: payload.city_country ? `${payload.name} (${payload.city_country})` : payload.name,
          url: '/app/memories?tab=map',
          tag: 'us-map-place',
        })
        showToast('Pinned to your map.')
      }

      await queryClient.invalidateQueries({ queryKey: ['memory_places', coupleId] })
      setEditorOpen(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save this place.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deletingPlace) return
    setDeleting(true)
    try {
      const { error: delError } = await getSupabaseClient()
        .from('memory_places')
        .delete()
        .eq('id', deletingPlace.id)
      if (delError) throw delError
      await queryClient.invalidateQueries({ queryKey: ['memory_places', coupleId] })
      if (selectedId === deletingPlace.id) setSelectedId(null)
      showToast('Pin removed from your map.')
      setDeletingPlace(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove that pin.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Interactive World Map Card */}
      <Card className="space-y-3 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-sage">
              <Compass className="h-3.5 w-3.5" /> Your world together
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Pin where you live, places you’ve been, and dream trips ahead.
            </p>
          </div>
          <Button className="min-h-10 px-4 py-2 text-xs" onClick={openAddModal} type="button">
            <Plus className="h-4 w-4" /> Pin place
          </Button>
        </div>

        <WorldMap
          onSelectPlace={(place) => setSelectedId((curr) => (curr === place.id ? null : place.id))}
          places={visiblePlaces}
          selectedPlaceId={selectedId}
        />

        {/* Legend & Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1" role="tablist" aria-label="Filter map pins">
          <button
            aria-selected={filter === 'all'}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              filter === 'all'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/5 dark:hover:text-warm-100'
            }`}
            onClick={() => setFilter('all')}
            role="tab"
            type="button"
          >
            All ({places.length})
          </button>
          {statusOptions.map(({ key, label }) => {
            const count = places.filter((p) => p.status === key).length
            return (
              <button
                aria-selected={filter === key}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-accent text-white shadow-sm'
                    : 'bg-black/[0.04] text-muted hover:text-ink dark:bg-white/5 dark:hover:text-warm-100'
                }`}
                key={key}
                onClick={() => setFilter(key)}
                role="tab"
                type="button"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: filter === key ? '#ffffff' : statusColors[key].fill }}
                />
                {label} ({count})
              </button>
            )
          })}
        </div>
      </Card>

      {error && (
        <Card className="border-red-200 bg-red-50/70 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
          Could not load your pinned places: {error.message}
        </Card>
      )}

      {/* Selected Place Highlight */}
      {selectedPlace && (
        <Card className="border-accent/30 bg-gradient-to-br from-sage/10 to-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusColors[selectedPlace.status].badge}`}>
                {statusColors[selectedPlace.status].label}
              </span>
              <h3 className="mt-2 font-display text-xl font-semibold text-ink dark:text-warm-100">
                {selectedPlace.name}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                {[
                  selectedPlace.city_country,
                  selectedPlace.visited_on ? formatCalendarDate(selectedPlace.visited_on) : null,
                  `Pinned by ${formatAuthor(selectedPlace.created_by, userId, partnerName)}`,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button
                aria-label={`Edit ${selectedPlace.name}`}
                className="rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10"
                onClick={() => openEditModal(selectedPlace)}
                type="button"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                aria-label={`Delete ${selectedPlace.name}`}
                className="rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                onClick={() => setDeletingPlace(selectedPlace)}
                type="button"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          {selectedPlace.story && (
            <p className="mt-3 text-sm leading-6 text-ink/90 dark:text-warm-100/90">{selectedPlace.story}</p>
          )}
        </Card>
      )}

      {/* Places List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((skeleton) => (
            <Card className="h-20 animate-pulse bg-card/70" key={skeleton}>
              <div className="h-4 w-32 rounded bg-black/5 dark:bg-white/10" />
              <div className="mt-3 h-3 w-48 rounded bg-black/5 dark:bg-white/10" />
            </Card>
          ))}
        </div>
      ) : visiblePlaces.length === 0 ? (
        <Card className="text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-sage/15 text-sage">
            <MapPinned className="h-6 w-6" />
          </div>
          <h3 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
            No pins in this view yet
          </h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
            Start by pinning both of your cities as “Our cities” to see the heart line connecting you across the map.
          </p>
          <Button className="mt-4" onClick={openAddModal} type="button" variant="secondary">
            <MapPin className="h-4 w-4" /> Pin your first place
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {visiblePlaces.map((place) => {
            const isSelected = place.id === selectedId
            const meta = statusColors[place.status] ?? statusColors.visited
            return (
              <Card
                className={`flex cursor-pointer items-start justify-between gap-3 transition ${
                  isSelected ? 'ring-2 ring-accent/40' : 'hover:border-accent/20'
                }`}
                key={place.id}
                onClick={() => setSelectedId(place.id)}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-sm"
                    style={{ backgroundColor: meta.fill }}
                  >
                    {place.status === 'home' ? (
                      <Home className="h-4 w-4" />
                    ) : place.status === 'dream' ? (
                      <Sparkles className="h-4 w-4" />
                    ) : (
                      <MapPin className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-ink dark:text-warm-100">{place.name}</h4>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {[place.city_country, place.visited_on ? formatCalendarDate(place.visited_on) : null]
                        .filter(Boolean)
                        .join(' • ') || `${place.latitude.toFixed(2)}°, ${place.longitude.toFixed(2)}°`}
                    </p>
                    {place.story && (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-ink/85 dark:text-warm-100/85">
                        {place.story}
                      </p>
                    )}
                  </div>
                </div>
                <div
                  className="flex shrink-0 gap-1"
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    aria-label={`Edit ${place.name}`}
                    className="rounded-full p-2 text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10"
                    onClick={() => openEditModal(place)}
                    type="button"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Delete ${place.name}`}
                    className="rounded-full p-2 text-muted hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
                    onClick={() => setDeletingPlace(place)}
                    type="button"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Add / Edit Place Modal */}
      <Modal
        onClose={() => setEditorOpen(false)}
        open={editorOpen}
        title={editingPlace ? 'Edit place' : 'Pin a place on your map'}
      >
        <form className="space-y-4" onSubmit={savePlace}>
          {/* Search box */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink dark:text-warm-100" htmlFor="place-search">
              Find a city or landmark
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                className="w-full rounded-2xl border border-stone-200 bg-white/80 py-2.5 pl-10 pr-10 text-sm text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
                id="place-search"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search Budapest, Kyoto, Hyde Park…"
                type="search"
                value={searchQuery}
              />
              {searching && (
                <LoaderCircle className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted" />
              )}
            </div>
            {suggestions.length > 0 && (
              <ul className="max-h-40 divide-y divide-black/5 overflow-y-auto rounded-2xl border border-stone-200 bg-card text-xs shadow-sm dark:divide-white/5 dark:border-white/10">
                {suggestions.map((item, idx) => (
                  <li key={`${item.lat}-${item.lon}-${idx}`}>
                    <button
                      className="w-full px-3.5 py-2.5 text-left text-ink transition hover:bg-accent/10 dark:text-warm-100"
                      onClick={() => pickSuggestion(item)}
                      type="button"
                    >
                      {item.display_name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {searchHint && <p className="text-xs text-muted">{searchHint}</p>}
          </div>

          {/* Mini-map tap picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Or tap the map to drop your pin</span>
              <span className="tabular-nums">
                {coords.latitude.toFixed(2)}°, {coords.longitude.toFixed(2)}°
              </span>
            </div>
            <WorldMap compact onPickCoords={setCoords} pickerCoords={coords} places={[]} />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {statusOptions.map(({ key, label, icon: Icon }) => (
              <button
                aria-pressed={status === key}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-2 text-[11px] font-semibold ring-1 transition sm:flex-row sm:gap-1.5 sm:px-2 sm:text-xs ${
                  status === key
                    ? 'bg-accent text-white ring-accent'
                    : 'bg-card text-muted ring-black/10 dark:ring-white/10'
                }`}
                key={key}
                onClick={() => setStatus(key)}
                type="button"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <Input
            label="Place name"
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder="The café by the river"
            required
            value={name}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="City / Country"
              maxLength={120}
              onChange={(event) => setCityCountry(event.target.value)}
              placeholder="Vienna, Austria"
              value={cityCountry}
            />
            <Input
              label={status === 'dream' ? 'Target date' : 'Date'}
              onChange={(event) => setVisitedOn(event.target.value)}
              type="date"
              value={visitedOn}
            />
          </div>

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <span>Why this place matters (optional)</span>
            <textarea
              className="min-h-20 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500"
              maxLength={600}
              onChange={(event) => setStory(event.target.value)}
              placeholder="We got caught in the rain and shared one umbrella…"
              value={story}
            />
          </label>

          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => setEditorOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={saving} className="flex-1" type="submit">
              {editingPlace ? 'Save changes' : 'Pin place'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal onClose={() => setDeletingPlace(null)} open={Boolean(deletingPlace)} title="Remove this pin?">
        <p className="text-sm leading-6 text-muted">
          “{deletingPlace?.name}” will be removed from your shared map.
        </p>
        <div className="mt-5 flex gap-3">
          <Button className="flex-1" onClick={() => setDeletingPlace(null)} type="button" variant="secondary">
            Keep it
          </Button>
          <Button busy={deleting} className="flex-1" onClick={() => void confirmDelete()} type="button" variant="danger">
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  )
}
