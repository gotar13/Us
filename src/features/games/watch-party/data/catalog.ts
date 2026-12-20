import type { WatchCatalogItem, WatchMediaType, WatchMood } from '../../../../types'
import rawCatalog from './catalog.json'

export const WATCH_CATALOG: WatchCatalogItem[] = rawCatalog as WatchCatalogItem[]

export const WATCH_CATALOG_MAP: Map<string, WatchCatalogItem> = new Map(
  WATCH_CATALOG.map((item) => [item.id, item]),
)

export const WATCH_TYPES: WatchMediaType[] = ['Movie', 'Series', 'Anime', 'Doc', 'Stand-up']

export const WATCH_MOODS: WatchMood[] = [
  'Cozy',
  'Laugh',
  'Thrilling',
  'Mind-bending',
  'Cry',
  'Background',
]

export const WATCH_GENRES: string[] = Array.from(
  new Set(WATCH_CATALOG.flatMap((item) => item.genres)),
).sort()

const tmdbKey = (import.meta.env.VITE_TMDB_API_KEY as string | undefined)?.trim()
export const isTmdbConfigured = Boolean(tmdbKey)

const posterCache = new Map<string, string | null>()

export async function fetchOptionalTmdbPoster(item: WatchCatalogItem): Promise<string | null> {
  if (!tmdbKey) return null
  const cached = posterCache.get(item.id)
  if (cached !== undefined) return cached

  const endpoint = item.type === 'Series' ? 'tv' : 'movie'
  const yearParam =
    endpoint === 'movie' ? `&year=${item.year}` : `&first_air_date_year=${item.year}`

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/search/${endpoint}?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(item.title)}${yearParam}`,
    )
    if (!res.ok) {
      posterCache.set(item.id, null)
      return null
    }
    const json = (await res.json()) as {
      results?: Array<{ poster_path?: string | null }>
    }
    const path = json.results?.[0]?.poster_path
    const url = path ? `https://image.tmdb.org/t/p/w500${path}` : null
    posterCache.set(item.id, url)
    return url
  } catch {
    posterCache.set(item.id, null)
    return null
  }
}
