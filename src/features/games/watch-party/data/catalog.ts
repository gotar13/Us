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
const tmdbUsesReadAccessToken = Boolean(tmdbKey && tmdbKey.split('.').length === 3)
export const isTmdbConfigured = Boolean(tmdbKey)

const posterCache = new Map<string, string | null>()

export async function fetchOptionalTmdbPoster(item: WatchCatalogItem): Promise<string | null> {
  if (!tmdbKey) return null
  const cached = posterCache.get(item.id)
  if (cached !== undefined) return cached

  const endpoint = item.type === 'Series' ? 'tv' : 'movie'
  const searchParams = new URLSearchParams({
    query: item.title,
    ...(endpoint === 'movie'
      ? { year: String(item.year) }
      : { first_air_date_year: String(item.year) }),
    ...(!tmdbUsesReadAccessToken ? { api_key: tmdbKey } : {}),
  })

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/search/${endpoint}?${searchParams.toString()}`,
      {
        headers: tmdbUsesReadAccessToken
          ? { Authorization: `Bearer ${tmdbKey}`, Accept: 'application/json' }
          : { Accept: 'application/json' },
      },
    )
    if (!res.ok) {
      posterCache.set(item.id, null)
      return null
    }
    const json = (await res.json()) as {
      results?: Array<{
        title?: string
        name?: string
        release_date?: string
        first_air_date?: string
        poster_path?: string | null
      }>
    }
    const normalizeTitle = (title: string) =>
      title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const expectedTitle = normalizeTitle(item.title)
    const matchingResult = json.results?.find((result) => {
      const resultTitle = endpoint === 'movie' ? result.title : result.name
      const releaseDate = endpoint === 'movie' ? result.release_date : result.first_air_date
      return (
        Boolean(result.poster_path) &&
        normalizeTitle(resultTitle ?? '') === expectedTitle &&
        releaseDate?.startsWith(String(item.year))
      )
    })
    const resultWithPoster = matchingResult ?? json.results?.find((result) => result.poster_path)
    const path = resultWithPoster?.poster_path
    const url = path ? `https://image.tmdb.org/t/p/w500${path}` : null
    posterCache.set(item.id, url)
    return url
  } catch {
    posterCache.set(item.id, null)
    return null
  }
}
