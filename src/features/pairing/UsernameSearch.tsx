import { useState, type FormEvent } from 'react'
import { Search, UserRoundPlus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import type { PublicProfile } from '../../types'

export function UsernameSearch() {
  const { profile } = useAuth()
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<PublicProfile[]>([])
  const [busy, setBusy] = useState(false)
  const [requested, setRequested] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const { showToast } = useToast()

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (term.trim().replace(/^@/, '').length < 2) {
      setError('Enter at least 2 characters to search.')
      return
    }
    setBusy(true)
    try {
      const { data, error: searchError } = await getSupabaseClient().rpc('search_profiles', {
        search_term: term.trim().replace(/^@/, ''),
      })
      if (searchError) throw searchError
      setResults(data ?? [])
      setSearched(true)
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Unable to search right now.')
    } finally {
      setBusy(false)
    }
  }

  async function requestPartner(person: PublicProfile) {
    setError(null)
    setBusy(true)
    try {
      const { error: requestError } = await getSupabaseClient().rpc('send_partner_request', { receiver_id: person.id })
      if (requestError) throw requestError
      setRequested((ids) => [...ids, person.id])
      notifyPartnerPush({
        mode: 'request_receiver',
        recipientId: person.id,
        title: 'New connection request ♡',
        body: `${profile?.display_name || 'Someone special'} wants to share a space with you.`,
        url: '/pair',
        tag: 'us-partner-request',
      })
      showToast(`Request sent to ${person.display_name}.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to send the request.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rose/20 text-terracotta"><Search className="h-5 w-5" /></span>
        <div>
          <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Find your person</h2>
          <p className="text-sm text-muted">Search by their exact or partial username.</p>
        </div>
      </div>
      <form className="flex items-end gap-2" onSubmit={search}>
        <Input autoCapitalize="none" autoComplete="off" containerClassName="flex-1" label="@username" maxLength={20} onChange={(event) => setTerm(event.target.value)} placeholder="their_username" required value={term} />
        <Button aria-label="Search users" busy={busy} className="shrink-0 px-4" type="submit"><Search className="h-4 w-4" /></Button>
      </form>
      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {searched && results.length === 0 && (
        <p className="mt-4 rounded-2xl bg-app p-4 text-sm leading-6 text-muted">
          No available match yet. Search only shows people who have finished profile setup and are not already paired. Ask your person to complete setup, then try their username again.
        </p>
      )}
      {results.length > 0 && (
        <ul className="mt-4 divide-y divide-black/5 dark:divide-white/10">
          {results.map((person) => (
            <li className="flex items-center justify-between gap-3 py-3" key={person.id}>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink dark:text-warm-100">{person.display_name}</p>
                <p className="truncate text-sm text-muted">@{person.username}</p>
              </div>
              <Button busy={busy} className="shrink-0 px-3" disabled={requested.includes(person.id)} onClick={() => void requestPartner(person)} type="button" variant="secondary">
                {requested.includes(person.id) ? 'Sent' : <><UserRoundPlus className="h-4 w-4" /> Request</>}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
