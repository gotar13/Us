import { useState, type FormEvent } from 'react'
import { Check, Copy, KeyRound, Plus, UsersRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../hooks/useAuth'
import { useCouple } from '../../hooks/useCouple'
import { notifyPartnerPush } from '../../lib/push'
import { getSupabaseClient } from '../../lib/supabase'

export function InviteCodeCard() {
  const { profile, refreshProfile } = useAuth()
  const { data: coupleData } = useCouple()
  const { showToast } = useToast()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [switchingToCode, setSwitchingToCode] = useState(false)
  const navigate = useNavigate()

  async function createSpace() {
    setBusy(true)
    setError(null)
    try {
      const { error: createError } = await getSupabaseClient().rpc('create_couple_space')
      if (createError) throw createError
      await refreshProfile()
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : 'Unable to create your space.'
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  async function joinSpace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error: joinError } = await getSupabaseClient().rpc('join_couple_by_code', { code: code.trim().toUpperCase() })
      if (joinError) throw joinError
      await refreshProfile()
      notifyPartnerPush({
        title: 'Your person joined your space ♡',
        body: `${profile?.display_name || 'Your partner'} connected using your invite code.`,
        url: '/app/home',
        tag: 'us-paired',
      })
      navigate('/app/home')
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : 'Unable to join this space.')
    } finally {
      setBusy(false)
    }
  }

  async function switchToAnotherCode() {
    setBusy(true)
    setError(null)
    try {
      const { error: cancelError } = await getSupabaseClient().rpc('cancel_empty_couple_space')
      if (cancelError) throw cancelError
      await refreshProfile()
      setSwitchingToCode(true)
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'Unable to cancel this invite.')
    } finally {
      setBusy(false)
    }
  }

  async function copyCode() {
    if (!coupleData?.couple.invite_code) return
    try {
      await navigator.clipboard.writeText(coupleData.couple.invite_code)
      setCopied(true)
      showToast('Invite code copied.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      showToast('Could not copy automatically. You can select the code to copy it.', 'error')
    }
  }

  return (
    <Card>
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent"><KeyRound className="h-5 w-5" /></span>
        <div>
          <h2 className="font-display text-xl font-semibold text-ink dark:text-warm-100">Connect with a code</h2>
          <p className="text-sm text-muted">Create a private space or join your person’s.</p>
        </div>
      </div>

      {coupleData?.couple && !switchingToCode ? (
        <div className="rounded-2xl bg-app p-4">
          <p className="text-sm font-medium text-muted">Your invite code</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-all font-mono text-2xl font-bold tracking-[0.16em] text-ink dark:text-warm-100 sm:text-3xl sm:tracking-[0.2em]">{coupleData.couple.invite_code}</p>
            <Button aria-label="Copy invite code" className="shrink-0 px-4" onClick={copyCode} type="button" variant="secondary">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span className="sr-only sm:not-sr-only">{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm text-muted">
            <UsersRound className="h-4 w-4 text-sage" />
            {coupleData.partner ? `Connected with ${coupleData.partner.display_name}.` : 'Waiting for your person to join…'}
          </p>
          {!coupleData.partner && (
            <Button busy={busy} className="mt-3 w-full" onClick={() => void switchToAnotherCode()} type="button" variant="ghost">
              Use a different invite code
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Button busy={busy} className="w-full" onClick={createSpace} type="button">
            <Plus className="h-4 w-4" /> Create a couple space
          </Button>
          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted">
            <span className="h-px flex-1 bg-black/10 dark:bg-white/10" /> or join with a code <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          </div>
          <form className="space-y-3" onSubmit={joinSpace}>
            <Input autoCapitalize="characters" autoComplete="off" label="6-character invite code" maxLength={6} onChange={(event) => setCode(event.target.value.toUpperCase())} pattern="[A-Za-z0-9]{6}" required value={code} />
            <Button busy={busy} className="w-full" type="submit" variant="secondary">Join their space</Button>
          </form>
        </div>
      )}
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {!profile?.couple_id && <p className="mt-4 text-xs leading-5 text-muted">Only share your invite code with the person you want to connect with.</p>}
    </Card>
  )
}
