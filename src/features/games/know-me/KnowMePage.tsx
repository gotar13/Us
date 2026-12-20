import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  BellRing,
  Eye,
  Lock,
  MessageCircleHeart,
  PenLine,
  Send,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../components/ui/Toast'
import { useAuth } from '../../../hooks/useAuth'
import { useCouple } from '../../../hooks/useCouple'
import type { Json, KnowMeRound } from '../../../lib/database.types'
import { notifyPartnerPush } from '../../../lib/push'
import { getSupabaseClient } from '../../../lib/supabase'
import type { KnowMeReactionEntry, KnowMeVibe } from '../../../types'
import { formatCalendarDate } from '../../memories/utils'
import { triggerGentleHaptic, useGamesRealtime, useKnowMeRounds } from '../useGames'
import { KNOW_ME_QUESTIONS, KNOW_ME_VIBES } from './questions'

const REACTION_EMOJIS = ['♡', '🥹', '😂', '🔥', '🫶', '✨']

function isRevealed(round: KnowMeRound): boolean {
  return Boolean(
    round.revealed_at ||
      (round.user1_answer && round.user1_answer.trim() && round.user2_answer && round.user2_answer.trim()),
  )
}

export function KnowMePage() {
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const coupleId = couple?.id

  const roundsQuery = useKnowMeRounds(coupleId)
  useGamesRealtime(coupleId)

  const [tab, setTab] = useState<'play' | 'archive'>('play')
  const [selectedVibe, setSelectedVibe] = useState<'All' | KnowMeVibe>('All')
  const [drawing, setDrawing] = useState(false)

  // Custom question modal
  const [customOpen, setCustomOpen] = useState(false)
  const [customText, setCustomText] = useState('')
  const [customVibe, setCustomVibe] = useState<KnowMeVibe>('Deep & Thoughtful')
  const [savingCustom, setSavingCustom] = useState(false)

  // Draft answers keyed by round.id
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({})
  const [guessDrafts, setGuessDrafts] = useState<Record<string, string>>({})
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [submittingId, setSubmittingId] = useState<string | null>(null)

  const rounds = roundsQuery.data ?? []
  const myName = profile?.display_name.split(' ')[0] || 'You'
  const partnerName = partner?.display_name.split(' ')[0] || 'Partner'

  const openRounds = useMemo(() => rounds.filter((r) => !isRevealed(r)), [rounds])
  const revealedRounds = useMemo(() => rounds.filter((r) => isRevealed(r)), [rounds])

  const filteredArchive = useMemo(
    () =>
      selectedVibe === 'All'
        ? revealedRounds
        : revealedRounds.filter((r) => r.category === selectedVibe),
    [revealedRounds, selectedVibe],
  )

  async function drawQuestionCard() {
    if (!user || !coupleId) return
    setDrawing(true)
    triggerGentleHaptic(15)
    try {
      const usedIds = new Set(rounds.map((r) => r.question_id))
      const pool = KNOW_ME_QUESTIONS.filter(
        (q) => (selectedVibe === 'All' || q.category === selectedVibe) && !usedIds.has(q.id),
      )
      const fallbackPool =
        pool.length > 0
          ? pool
          : KNOW_ME_QUESTIONS.filter((q) => selectedVibe === 'All' || q.category === selectedVibe)

      const picked = fallbackPool[Math.floor(Math.random() * fallbackPool.length)] ?? KNOW_ME_QUESTIONS[0]

      const { error } = await getSupabaseClient().from('know_me_rounds').insert({
        couple_id: coupleId,
        question_id: picked.id,
        question_text: picked.text,
        category: picked.category,
        asked_by_user_id: user.id,
      })
      if (error) throw error

      await queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })
      setTab('play')
      notifyPartnerPush({
        title: `💭 New prompt from ${myName}`,
        body: `“${picked.text}”`,
        url: '/app/games/know-me',
        tag: 'know-me-draw',
      })
      showToast('Drew a fresh card for the two of you ♡')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not draw a card.', 'error')
    } finally {
      setDrawing(false)
    }
  }

  async function createCustomQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !coupleId || !customText.trim()) return
    setSavingCustom(true)
    try {
      const { error } = await getSupabaseClient().from('know_me_rounds').insert({
        couple_id: coupleId,
        question_id: `custom-${Date.now()}`,
        question_text: customText.trim(),
        category: customVibe,
        asked_by_user_id: user.id,
      })
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })
      notifyPartnerPush({
        title: `💌 ${myName} asked you a custom question`,
        body: `“${customText.trim()}”`,
        url: '/app/games/know-me',
        tag: 'know-me-custom',
      })
      setCustomText('')
      setCustomOpen(false)
      setTab('play')
      showToast('Custom card placed on the table!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save custom prompt.', 'error')
    } finally {
      setSavingCustom(false)
    }
  }

  async function submitMyAnswer(round: KnowMeRound) {
    if (!user || !coupleId) return
    const ans = (answerDrafts[round.id] ?? '').trim()
    const guess = (guessDrafts[round.id] ?? '').trim()
    if (!ans) return

    setSubmittingId(round.id)
    triggerGentleHaptic(18)
    try {
      const amIUser1 = round.asked_by_user_id === user.id
      const partnerAnswered = Boolean(
        amIUser1 ? round.user2_answer?.trim() : round.user1_answer?.trim(),
      )

      const payload = amIUser1
        ? {
            user1_answer: ans,
            user1_guess: guess || null,
            ...(partnerAnswered ? { revealed_at: new Date().toISOString() } : {}),
          }
        : {
            user2_answer: ans,
            user2_guess: guess || null,
            ...(partnerAnswered ? { revealed_at: new Date().toISOString() } : {}),
          }

      const { error } = await getSupabaseClient()
        .from('know_me_rounds')
        .update(payload)
        .eq('id', round.id)

      if (error) throw error

      await queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })

      notifyPartnerPush({
        title: partnerAnswered
          ? `✨ Answers revealed with ${myName}!`
          : `🔒 ${myName} answered a prompt!`,
        body: partnerAnswered
          ? `Come read both answers to “${round.question_text}” ♡`
          : `Add your answer to unseal “${round.question_text}” ♡`,
        url: '/app/games/know-me',
        tag: `know-me-${round.id}`,
      })

      showToast(
        partnerAnswered
          ? 'Seal broken — both answers revealed! ♡'
          : `Sealed! Reveals as soon as ${partnerName} answers.`,
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit answer.', 'error')
    } finally {
      setSubmittingId(null)
    }
  }

  async function saveReaction(round: KnowMeRound, emoji?: string, comment?: string) {
    if (!user || !coupleId) return
    const existing = ((round.reactions_json ?? {}) as Record<string, KnowMeReactionEntry>)
    const mine = existing[user.id] ?? {}
    const updatedEntry: KnowMeReactionEntry = {
      emoji: emoji ?? mine.emoji,
      comment: comment !== undefined ? comment : mine.comment,
      updatedAt: new Date().toISOString(),
    }

    triggerGentleHaptic(10)
    try {
      const { error } = await getSupabaseClient()
        .from('know_me_rounds')
        .update({
          reactions_json: {
            ...existing,
            [user.id]: updatedEntry,
          } as unknown as Json,
        })
        .eq('id', round.id)

      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save reaction.', 'error')
    }
  }

  async function removeRound(roundId: string) {
    if (!coupleId) return
    try {
      const { error } = await getSupabaseClient().from('know_me_rounds').delete().eq('id', roundId)
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['know_me_rounds', coupleId] })
      showToast('Card removed.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove card.', 'error')
    }
  }

  function renderRevealedCard(round: KnowMeRound) {
    if (!user) return null
    const amIUser1 = round.asked_by_user_id === user.id
    const myAns = amIUser1 ? round.user1_answer : round.user2_answer
    const theirAns = amIUser1 ? round.user2_answer : round.user1_answer
    const myGuess = amIUser1 ? round.user1_guess : round.user2_guess
    const theirGuess = amIUser1 ? round.user2_guess : round.user1_guess

    const reactions = ((round.reactions_json ?? {}) as Record<string, KnowMeReactionEntry>)
    const myReaction = reactions[user.id]
    const partnerReaction = partner ? reactions[partner.id] : undefined
    const commentText = commentDrafts[round.id] ?? myReaction?.comment ?? ''

    return (
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        initial={{ opacity: 0, y: 8 }}
        key={round.id}
        transition={{ duration: 0.25 }}
      >
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <span className="rounded-full bg-sage/15 px-3 py-0.5 text-[11px] font-semibold text-sage">
              {round.category}
            </span>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>{formatCalendarDate(round.revealed_at ?? round.created_at)}</span>
              <button
                aria-label="Delete card"
                className="rounded-full p-1 text-muted hover:text-red-600"
                onClick={() => void removeRound(round.id)}
                type="button"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <h3 className="font-display text-lg font-semibold leading-snug text-ink dark:text-warm-100">
            {round.question_text}
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-rose/10 p-3.5 dark:bg-white/5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-terracotta">
                {myName}
              </p>
              <p className="mt-1.5 break-words text-sm leading-6 text-ink dark:text-warm-100">
                {myAns}
              </p>
              {theirGuess && (
                <p className="mt-2 border-t border-black/5 pt-2 text-xs italic text-muted dark:border-white/10">
                  {partnerName} guessed you’d say: “{theirGuess}”
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-sage/10 p-3.5 dark:bg-white/5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sage">
                {partnerName}
              </p>
              <p className="mt-1.5 break-words text-sm leading-6 text-ink dark:text-warm-100">
                {theirAns}
              </p>
              {myGuess && (
                <p className="mt-2 border-t border-black/5 pt-2 text-xs italic text-muted dark:border-white/10">
                  You guessed they’d say: “{myGuess}”
                </p>
              )}
            </div>
          </div>

          {/* Emoji Reactions & Mini-Comments */}
          <div className="space-y-2.5 border-t border-black/5 pt-3 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {REACTION_EMOJIS.map((em) => (
                  <button
                    aria-label={`React ${em}`}
                    className={`rounded-full px-2.5 py-1 text-sm transition ${
                      myReaction?.emoji === em
                        ? 'bg-accent text-white shadow-sm'
                        : 'bg-black/[0.04] hover:bg-accent/15 dark:bg-white/10'
                    }`}
                    key={em}
                    onClick={() => void saveReaction(round, em)}
                    type="button"
                  >
                    {em}
                  </button>
                ))}
              </div>
              {partnerReaction?.emoji && (
                <span className="rounded-full bg-sage/15 px-2.5 py-1 text-xs font-medium text-sage">
                  {partnerName} reacted {partnerReaction.emoji}
                </span>
              )}
            </div>

            {partnerReaction?.comment && (
              <p className="rounded-xl bg-black/[0.03] px-3 py-2 text-xs text-ink dark:bg-white/5 dark:text-warm-100">
                <strong className="text-sage">{partnerName}:</strong> {partnerReaction.comment}
              </p>
            )}

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void saveReaction(round, undefined, commentText.trim())
                showToast('Note added to card ♡')
              }}
            >
              <input
                aria-label="Leave a sweet note on this card"
                className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white/80 px-3 py-2 text-xs text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                maxLength={180}
                onChange={(e) =>
                  setCommentDrafts((prev) => ({ ...prev, [round.id]: e.target.value }))
                }
                placeholder="Add a little note or reaction…"
                value={commentText}
              />
              <button
                aria-label="Save note"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent transition hover:bg-accent hover:text-white"
                type="submit"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </Card>
      </motion.div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          className="inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-1.5 text-xs font-semibold text-muted shadow-sm ring-1 ring-black/5 transition hover:text-ink dark:ring-white/10 dark:hover:text-warm-100"
          to="/app/games"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Play hub
        </Link>
        <span className="text-xs font-medium text-muted">
          {KNOW_ME_QUESTIONS.length} prompts • No scorekeeping
        </span>
      </div>

      {/* Hero & Deck Controls */}
      <Card className="space-y-4 bg-gradient-to-br from-rose/15 via-card to-sage/15">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">
            How well do you know me?
          </p>
          <h2 className="mt-1.5 font-display text-2xl font-semibold text-ink dark:text-warm-100">
            Answer privately, reveal together.
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Pick a vibe and draw a card. Both answers stay blurred until you’ve each shared yours.
          </p>
        </div>

        {/* Vibe Deck Selector */}
        <div className="flex flex-wrap gap-1.5">
          {(['All', ...KNOW_ME_VIBES] as const).map((vibe) => (
            <button
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                selectedVibe === vibe
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-card/85 text-muted ring-1 ring-black/5 hover:text-ink dark:bg-white/5 dark:ring-white/10 dark:hover:text-warm-100'
              }`}
              key={vibe}
              onClick={() => setSelectedVibe(vibe)}
              type="button"
            >
              {vibe}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button busy={drawing} className="flex-1" onClick={() => void drawQuestionCard()} type="button">
            <Shuffle className="h-4 w-4" /> Draw a card
          </Button>
          <Button onClick={() => setCustomOpen(true)} type="button" variant="secondary">
            <PenLine className="h-4 w-4" /> Write custom
          </Button>
        </div>
      </Card>

      {/* Play vs Archive Switcher */}
      <div className="flex gap-2" role="tablist">
        <button
          aria-selected={tab === 'play'}
          className={`flex-1 rounded-2xl py-2.5 text-xs font-semibold transition ${
            tab === 'play'
              ? 'bg-accent text-white shadow-cozy'
              : 'bg-card text-muted ring-1 ring-black/5 dark:ring-white/10'
          }`}
          onClick={() => setTab('play')}
          role="tab"
          type="button"
        >
          On the table ({openRounds.length})
        </button>
        <button
          aria-selected={tab === 'archive'}
          className={`flex-1 rounded-2xl py-2.5 text-xs font-semibold transition ${
            tab === 'archive'
              ? 'bg-accent text-white shadow-cozy'
              : 'bg-card text-muted ring-1 ring-black/5 dark:ring-white/10'
          }`}
          onClick={() => setTab('archive')}
          role="tab"
          type="button"
        >
          Revealed archive ({revealedRounds.length})
        </button>
      </div>

      {tab === 'play' ? (
        <div className="space-y-4">
          {openRounds.length === 0 ? (
            <Card className="py-8 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/10 text-accent">
                <MessageCircleHeart className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-lg font-semibold text-ink dark:text-warm-100">
                Ready for a good conversation?
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                Draw a prompt above—from silly hypotheticals to late-night deep talks—and answer at your own pace.
              </p>
            </Card>
          ) : (
            openRounds.map((round) => {
              if (!user) return null
              const amIUser1 = round.asked_by_user_id === user.id
              const mySavedAnswer = amIUser1 ? round.user1_answer : round.user2_answer
              const partnerSavedAnswer = amIUser1 ? round.user2_answer : round.user1_answer

              return (
                <Card className="space-y-4" key={round.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-accent/15 px-3 py-0.5 text-[11px] font-semibold text-accent">
                      {round.category}
                    </span>
                    <button
                      aria-label="Discard prompt"
                      className="rounded-full p-1 text-muted hover:text-red-600"
                      onClick={() => void removeRound(round.id)}
                      type="button"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <h3 className="font-display text-xl font-semibold leading-snug text-ink dark:text-warm-100">
                    {round.question_text}
                  </h3>

                  {/* Partner's locked/waiting status */}
                  <div className="flex items-center justify-between rounded-2xl bg-black/[0.03] px-3.5 py-2.5 text-xs dark:bg-white/5">
                    {partnerSavedAnswer ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-sage">
                          <Lock className="h-3.5 w-3.5" /> {partnerName} answered — blurred until you submit!
                        </span>
                        <span aria-hidden="true" className="select-none blur-sm text-muted">
                          Hidden cozy thought
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">{partnerName} hasn’t answered yet</span>
                    )}
                  </div>

                  {mySavedAnswer ? (
                    <div className="space-y-3 rounded-2xl border border-sage/25 bg-sage/10 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-sage">
                        <Sparkles className="h-3.5 w-3.5" /> Your answer is sealed
                      </p>
                      <p className="text-sm text-ink dark:text-warm-100">“{mySavedAnswer}”</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-muted">
                          Reveals automatically once {partnerName} answers.
                        </span>
                        <Button
                          className="min-h-9 px-3 py-1.5 text-xs"
                          onClick={() => {
                            notifyPartnerPush({
                              title: `💭 ${myName} answered a card!`,
                              body: `Answer “${round.question_text}” to reveal both responses ♡`,
                              url: '/app/games/know-me',
                              tag: `know-me-nudge-${round.id}`,
                            })
                            showToast(`Nudged ${partnerName} ♡`)
                          }}
                          type="button"
                          variant="secondary"
                        >
                          <BellRing className="h-3.5 w-3.5" /> Nudge
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void submitMyAnswer(round)
                      }}
                    >
                      <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
                        <span>Your honest answer</span>
                        <textarea
                          className="min-h-24 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                          maxLength={1200}
                          onChange={(e) =>
                            setAnswerDrafts((prev) => ({ ...prev, [round.id]: e.target.value }))
                          }
                          placeholder="Write your answer…"
                          required
                          value={answerDrafts[round.id] ?? ''}
                        />
                      </label>

                      <label className="block space-y-1.5 text-xs font-medium text-muted">
                        <span>Optional: Guess what {partnerName} will say</span>
                        <input
                          className="w-full rounded-2xl border border-stone-200 bg-white/80 px-3.5 py-2.5 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                          maxLength={400}
                          onChange={(e) =>
                            setGuessDrafts((prev) => ({ ...prev, [round.id]: e.target.value }))
                          }
                          placeholder={`I bet ${partnerName} says…`}
                          value={guessDrafts[round.id] ?? ''}
                        />
                      </label>

                      <Button
                        busy={submittingId === round.id}
                        className="w-full"
                        type="submit"
                      >
                        <Eye className="h-4 w-4" />
                        {partnerSavedAnswer ? 'Submit & reveal both answers!' : 'Lock in my answer'}
                      </Button>
                    </form>
                  )}
                </Card>
              )
            })
          )}

          {/* Show latest revealed card right underneath if one exists for cozy continuity */}
          {revealedRounds.length > 0 && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sage">
                Most recently revealed
              </p>
              {renderRevealedCard(revealedRounds[0])}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredArchive.length === 0 ? (
            <Card className="py-8 text-center text-sm text-muted">
              Answered cards will collect here like a conversation scrapbook.
            </Card>
          ) : (
            filteredArchive.map((round) => renderRevealedCard(round))
          )}
        </div>
      )}

      {/* Custom Question Modal */}
      <Modal onClose={() => setCustomOpen(false)} open={customOpen} title="Write your own prompt">
        <form className="space-y-4" onSubmit={createCustomQuestion}>
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Vibe tag</p>
            <div className="flex flex-wrap gap-1.5">
              {KNOW_ME_VIBES.map((vibe) => (
                <button
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    customVibe === vibe
                      ? 'bg-accent text-white'
                      : 'bg-black/[0.04] text-muted dark:bg-white/10'
                  }`}
                  key={vibe}
                  onClick={() => setCustomVibe(vibe)}
                  type="button"
                >
                  {vibe}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100">
            <span>Your question</span>
            <textarea
              className="min-h-24 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={400}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Ask anything you’re curious to answer together…"
              required
              value={customText}
            />
          </label>

          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setCustomOpen(false)} type="button" variant="secondary">
              Cancel
            </Button>
            <Button busy={savingCustom} className="flex-1" type="submit">
              Place card
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
