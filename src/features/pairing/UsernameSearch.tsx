import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Check, Loader2, Search, UserRoundPlus, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import type { PublicProfile } from '../../types'

const SEARCH_DEBOUNCE_MS = 280

function SearchResultAvatar({ person }: { person: PublicProfile }) {
  const [imgFailed, setImgFailed] = useState(false)
  const label = (person.display_name || person.username || '?').trim()
  const initial = (label[0] || '?').toUpperCase()

  if (person.avatar_url && !imgFailed) {
    return (
      <img
        alt={`${label} avatar`}
        className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15"
        loading="lazy"
        onError={() => setImgFailed(true)}
        src={person.avatar_url}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-rose/30 to-terracotta/25 font-display text-base font-semibold text-terracotta ring-1 ring-black/5 dark:ring-white/10"
    >
      {initial}
    </span>
  )
}

export function UsernameSearch() {
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [term, setTerm] = useState('')
  const [results, setResults] = useState<PublicProfile[]>([])
  const [searching, setSearching] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [requestedIds, setRequestedIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [completedQuery, setCompletedQuery] = useState<string | null>(null)

  const requestSeqRef = useRef(0)
  const debounceTimerRef = useRef<number | null>(null)

  // Read existing pending requests so already-invited users show "Invite Sent" right away
  const pendingRequestsQuery = useQuery({
    queryKey: ['partner-requests', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: reqErr } = await getSupabaseClient().rpc('list_partner_requests')
      if (reqErr) {
        console.error('[UsernameSearch] list_partner_requests RPC error:', reqErr)
        throw reqErr
      }
      return data
    },
  })

  const alreadyPendingUserIds = useMemo(() => {
    const ids = new Set<string>(requestedIds)
    for (const req of pendingRequestsQuery.data ?? []) {
      if (req.sender_id === user?.id) ids.add(req.receiver_id)
      if (req.receiver_id === user?.id) ids.add(req.sender_id)
    }
    return ids
  }, [pendingRequestsQuery.data, requestedIds, user?.id])

  const cleanedTerm = useMemo(() => term.trim().replace(/^@+/, '').trim(), [term])

  const executeSearch = useCallback(async (query: string) => {
    const seq = ++requestSeqRef.current
    if (query.length < 1) {
      setResults([])
      setSearching(false)
      setError(null)
      setCompletedQuery(null)
      return
    }

    setSearching(true)
    setError(null)

    try {
      const { data, error: searchError } = await getSupabaseClient().rpc(
        'search_users_by_username',
        { search_term: query },
      )

      if (seq !== requestSeqRef.current) return

      if (searchError) {
        console.error('[UsernameSearch] Supabase search_users_by_username error:', searchError)
        if (
          searchError.code === 'PGRST202' ||
          /search_users_by_username/i.test(searchError.message)
        ) {
          throw new Error(
            'Database search function is missing. Run supabase/migrations/009_fix_username_search.sql in the Supabase SQL Editor.',
          )
        }
        throw new Error(searchError.message || 'Unable to search usernames right now.')
      }

      setResults(data ?? [])
      setCompletedQuery(query)
    } catch (caughtError) {
      if (seq !== requestSeqRef.current) return
      console.error('[UsernameSearch] Search failed:', caughtError)
      setResults([])
      setError(
        caughtError instanceof Error ? caughtError.message : 'Unable to search usernames right now.',
      )
      setCompletedQuery(query)
    } finally {
      if (seq === requestSeqRef.current) {
        setSearching(false)
      }
    }
  }, [])

  // Debounced live search whenever cleanedTerm changes
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }

    if (cleanedTerm.length < 1) {
      requestSeqRef.current += 1
      setResults([])
      setSearching(false)
      setError(null)
      setCompletedQuery(null)
      return
    }

    setSearching(true)
    setError(null)

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null
      void executeSearch(cleanedTerm)
    }, SEARCH_DEBOUNCE_MS)

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
    }
  }, [cleanedTerm, executeSearch])

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (cleanedTerm.length < 1) {
      setError('Type at least 1 character of a username or display name.')
      return
    }
    void executeSearch(cleanedTerm)
  }

  function clearSearch() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    requestSeqRef.current += 1
    setTerm('')
    setResults([])
    setSearching(false)
    setError(null)
    setCompletedQuery(null)
  }

  async function requestPartner(person: PublicProfile) {
    setError(null)
    setSendingId(person.id)
    try {
      const { error: requestError } = await getSupabaseClient().rpc('send_partner_request', {
        receiver_id: person.id,
      })
      if (requestError) {
        console.error('[UsernameSearch] send_partner_request RPC error:', requestError)
        throw new Error(requestError.message || 'Unable to send invite.')
      }

      setRequestedIds((ids) => (ids.includes(person.id) ? ids : [...ids, person.id]))
      void queryClient.invalidateQueries({ queryKey: ['partner-requests'] })

      notifyPartnerPush({
        mode: 'request_receiver',
        recipientId: person.id,
        title: 'New connection request ♡',
        body: `${profile?.display_name || 'Someone special'} wants to share a space with you.`,
        url: '/pair',
        tag: 'us-partner-request',
      })
      showToast(`Invite sent to ${person.display_name || `@${person.username}`}.`)
    } catch (caughtError) {
      console.error('[UsernameSearch] Failed to send partner request:', caughtError)
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to send the invite.')
    } finally {
      setSendingId(null)
    }
  }

  const showNoResults =
    !searching && !error && cleanedTerm.length >= 1 && completedQuery === cleanedTerm && results.length === 0

  return (
    <Card>
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose/20 text-terracotta">
          <Search className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">
            Find your person
          </h2>
          <p className="text-sm text-muted">
            Search by their @username or display name.
          </p>
        </div>
      </div>

      <form className="flex items-end gap-2" onSubmit={handleFormSubmit}>
        <div className="relative min-w-0 flex-1">
          <Input
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            className={term ? 'pr-10' : ''}
            label="Username or name"
            maxLength={60}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="@their_username"
            spellCheck={false}
            value={term}
          />
          {term ? (
            <button
              aria-label="Clear search"
              className="absolute bottom-2.5 right-2.5 rounded-full p-1.5 text-muted transition hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-warm-100"
              onClick={clearSearch}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <Button
          aria-label="Search users"
          busy={searching}
          className="shrink-0 px-4"
          type="submit"
        >
          <Search className="h-4 w-4" />
        </Button>
      </form>

      {/* Error State */}
      {error ? (
        <div
          className="mt-3 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 break-words leading-5">{error}</p>
        </div>
      ) : null}

      {/* Loading State */}
      {searching && results.length === 0 ? (
        <div
          aria-live="polite"
          className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-app p-4 text-sm text-muted"
        >
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>Searching for “{cleanedTerm}”…</span>
        </div>
      ) : null}

      {/* Empty / No Users Found State */}
      {showNoResults ? (
        <div className="mt-4 rounded-2xl bg-app p-4 text-sm leading-6 text-muted">
          <p className="font-semibold text-ink dark:text-warm-100">
            No unpaired users found matching “@{cleanedTerm}”.
          </p>
          <p className="mt-1 text-xs leading-5 text-muted">
            Check the spelling or ask your partner to finish setting up their @username on the
            profile setup screen.
          </p>
        </div>
      ) : null}

      {/* Matching Users List */}
      {results.length > 0 ? (
        <ul
          aria-label="Matching users"
          className="mt-4 divide-y divide-black/5 dark:divide-white/10"
        >
          {results.map((person) => {
            const isPending = alreadyPendingUserIds.has(person.id)
            const displayLabel = person.display_name?.trim() || person.username || 'Us member'
            return (
              <li
                className="flex items-center justify-between gap-3 py-3"
                key={person.id}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <SearchResultAvatar person={person} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink dark:text-warm-100">
                      {displayLabel}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {person.username ? `@${person.username}` : 'Setting up username…'}
                    </p>
                  </div>
                </div>

                <Button
                  busy={sendingId === person.id}
                  className="shrink-0 px-3.5"
                  disabled={isPending || (sendingId !== null && sendingId !== person.id)}
                  onClick={() => void requestPartner(person)}
                  type="button"
                  variant={isPending ? 'ghost' : 'secondary'}
                >
                  {isPending ? (
                    <>
                      <Check className="h-4 w-4 text-sage" /> Invite Sent
                    </>
                  ) : (
                    <>
                      <UserRoundPlus className="h-4 w-4" /> Send Invite
                    </>
                  )}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </Card>
  )
}
