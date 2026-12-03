import { useCallback } from 'react'
import { ArrowDownLeft, ArrowUpRight, Check, X } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { useRealtime } from '../../hooks/useRealtime'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'
import type { PartnerRequestWithProfiles } from '../../lib/database.types'

export function PendingRequests() {
  const { user, profile, refreshProfile } = useAuth()
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['partner-requests'] })
  }, [queryClient])
  const requests = useQuery({
    queryKey: ['partner-requests', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().rpc('list_partner_requests')
      if (error) throw error
      return data
    },
  })

  useRealtime('partner_requests', Boolean(user), () => invalidate())

  async function respond(request: PartnerRequestWithProfiles, action: 'accept' | 'decline' | 'cancel') {
    try {
      const supabase = getSupabaseClient()
      const response = action === 'accept'
        ? await supabase.rpc('accept_partner_request', { request_id: request.id })
        : await supabase.from('partner_requests').update({ status: action === 'decline' ? 'declined' : 'cancelled' }).eq('id', request.id)
      if (response.error) throw response.error
      if (action === 'accept') {
        await refreshProfile()
        notifyPartnerPush({
          title: 'You’re connected! ♡',
          body: `${profile?.display_name || 'Your person'} accepted your request — welcome to Us.`,
          url: '/app/home',
          tag: 'us-paired',
        })
      }
      invalidate()
      showToast(action === 'accept' ? 'You’re connected. Welcome to your shared space!' : 'Request updated.')
    } catch (responseError) {
      showToast(responseError instanceof Error ? responseError.message : 'Unable to update this request.', 'error')
    }
  }

  if (requests.isLoading) return <p className="px-1 text-sm text-muted">Checking your requests…</p>
  if (requests.error) return <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{requests.error.message}</p>
  if (!requests.data?.length) return null

  const incoming = requests.data.filter((request) => request.receiver_id === user?.id)
  const outgoing = requests.data.filter((request) => request.sender_id === user?.id)

  return (
    <Card>
      <h2 className="mb-3 font-display text-xl font-semibold text-ink dark:text-warm-100">Connection requests</h2>
      <ul className="space-y-3">
        {incoming.map((request) => (
          <li className="rounded-2xl bg-app p-4" key={request.id}>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-accent"><ArrowDownLeft className="h-4 w-4" /> Incoming</div>
            <p className="mt-2 break-words font-semibold text-ink dark:text-warm-100">{request.sender_display_name} <span className="font-normal text-muted">@{request.sender_username}</span></p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="flex-1 px-3" onClick={() => void respond(request, 'accept')} type="button"><Check className="h-4 w-4" /> Accept</Button>
              <Button className="px-3" onClick={() => void respond(request, 'decline')} type="button" variant="secondary"><X className="h-4 w-4" /> Decline</Button>
            </div>
          </li>
        ))}
        {outgoing.map((request) => (
          <li className="rounded-2xl bg-app p-4" key={request.id}>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted"><ArrowUpRight className="h-4 w-4" /> Waiting for</div>
            <p className="mt-2 font-semibold text-ink dark:text-warm-100">{request.receiver_display_name} <span className="font-normal text-muted">@{request.receiver_username}</span></p>
            <Button className="mt-3 w-full" onClick={() => void respond(request, 'cancel')} type="button" variant="ghost">Cancel request</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
