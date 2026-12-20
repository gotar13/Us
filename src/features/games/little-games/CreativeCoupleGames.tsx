import { useState, type FormEvent } from 'react'
import { Eye, Sparkles } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Input } from '../../../components/ui/Input'
import type { Json } from '../../../lib/database.types'
import type { GameRendererProps } from './BoardStrategyGames'
import { DrawingCanvas } from './DrawingCanvas'

function normalizeAnswer(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

// ============================================================================
// 16. DRAW & GUESS
// ============================================================================
export function DrawAndGuessGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const drawerId = String(st.drawerId ?? userId)
  const guesserId = String(st.guesserId ?? partnerId)
  const phase = String(st.phase ?? 'drawing')
  const promptOptions = (Array.isArray(st.promptOptions) ? st.promptOptions : []) as string[]
  const secretPrompt = String(st.secretPrompt ?? '')
  const imageDataUrl = String(st.imageDataUrl ?? '')
  const guesses = (Array.isArray(st.guesses) ? st.guesses : []) as string[]

  const [pickedPrompt, setPickedPrompt] = useState(promptOptions[0] ?? '')
  const [guessInput, setGuessInput] = useState('')

  async function sendArtwork(dataUrl: string) {
    if (!pickedPrompt.trim() || busy) return
    await commitMove({
      nextState: {
        ...st,
        phase: 'guessing',
        secretPrompt: pickedPrompt.trim(),
        imageDataUrl: dataUrl,
        guesses: [],
      } as Record<string, Json>,
      nextTurnUserId: guesserId,
      pushBody: 'A fresh hand-drawn masterpiece is waiting for your guess 🎨',
    })
  }

  async function submitGuess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!guessInput.trim() || busy || !myTurn) return
    const g = guessInput.trim()
    setGuessInput('')
    const nextGuesses = [...guesses, g]
    const normSecret = normalizeAnswer(secretPrompt)
    const normGuess = normalizeAnswer(g)
    const solved =
      normGuess === normSecret ||
      (normSecret.length >= 5 && (normGuess.includes(normSecret) || normSecret.includes(normGuess) && normGuess.length >= 5))

    await commitMove({
      nextState: { ...st, guesses: nextGuesses } as Record<string, Json>,
      nextTurnUserId: solved ? null : guesserId,
      status: solved ? 'completed' : 'active',
      winnerUserId: solved ? guesserId : null,
      silentPush: !solved,
      pushBody: solved ? `Guessed your drawing: "${secretPrompt}"! 🎉` : undefined,
    })
  }

  async function revealDrawingAnswer() {
    await commitMove({
      nextState: st as Record<string, Json>,
      nextTurnUserId: null,
      status: 'completed',
      winnerUserId: null,
      pushBody: `Revealed Draw & Guess prompt: "${secretPrompt}" ♡`,
    })
  }

  if (phase === 'drawing') {
    if (userId !== drawerId) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is sketching something for you…
          </p>
          <p className="mt-1 text-xs text-muted">It’ll pop right onto your canvas as soon as they send it.</p>
        </Card>
      )
    }

    return (
      <Card className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Pick or edit your prompt</p>
          <div className="flex flex-wrap gap-1.5">
            {promptOptions.map((opt) => (
              <button
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  pickedPrompt === opt ? 'bg-accent text-white' : 'bg-black/[0.04] text-muted dark:bg-white/10'
                }`}
                key={opt}
                onClick={() => setPickedPrompt(opt)}
                type="button"
              >
                {opt}
              </button>
            ))}
          </div>
          <Input
            label="What you’re drawing"
            maxLength={60}
            onChange={(e) => setPickedPrompt(e.target.value)}
            placeholder="Or type any custom prompt…"
            required
            value={pickedPrompt}
          />
        </div>

        <DrawingCanvas
          busy={busy}
          onSubmitDrawing={(url) => void sendArtwork(url)}
          submitLabel={`Send sketch to ${partnerName}`}
        />
      </Card>
    )
  }

  return (
    <Card className="space-y-4">
      {(userId === drawerId || session.status === 'completed') && (
        <div className="rounded-2xl bg-sage/15 px-3.5 py-2 text-center text-xs font-semibold text-sage">
          Prompt: “{secretPrompt}”
        </div>
      )}

      <div className="mx-auto max-w-[320px] overflow-hidden rounded-2xl border border-black/10 bg-[#fffdf9] shadow-sm dark:border-white/10">
        {imageDataUrl && <img alt="Partner drawing" className="block w-full" src={imageDataUrl} />}
      </div>

      {guesses.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {guesses.map((g, idx) => (
            <span className="rounded-full bg-black/[0.05] px-3 py-1 text-xs text-muted dark:bg-white/10" key={idx}>
              “{g}”
            </span>
          ))}
        </div>
      )}

      {session.status === 'active' && userId === guesserId && (
        <form className="space-y-3" onSubmit={submitGuess}>
          <Input
            hint={`Clue: ${secretPrompt.split(' ').length} ${secretPrompt.split(' ').length === 1 ? 'word' : 'words'} (${secretPrompt.length} chars)`}
            label="What did they draw?"
            maxLength={80}
            onChange={(e) => setGuessInput(e.target.value)}
            placeholder="Type your guess…"
            required
            value={guessInput}
          />
          <div className="flex gap-2">
            {guesses.length >= 3 && (
              <Button onClick={() => void revealDrawingAnswer()} type="button" variant="secondary">
                Reveal
              </Button>
            )}
            <Button busy={busy} className="flex-1" type="submit">
              Guess
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}

// ============================================================================
// 17. PASS THE DRAWING (Exquisite Corpse: Head -> Torso -> Legs)
// ============================================================================
const CORPSE_PARTS = ['1. Draw the Head & Neck (extend neck lines to the very bottom!)', '2. Draw the Torso & Arms (connect to the seam at top, extend waist to bottom!)', '3. Draw the Legs & Feet (connect to the seam at top!)']

export function PassTheDrawingGame({ session, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const step = Number(st.step ?? 0)
  const panels = (Array.isArray(st.panels) ? st.panels : ['', '', '']) as string[]
  const creatureName = String(st.creatureName ?? '')
  const [nameInput, setNameInput] = useState('')

  async function submitPanel(dataUrl: string) {
    if (!myTurn || busy || step >= 3) return
    const nextPanels = [...panels]
    nextPanels[step] = dataUrl
    const nextStep = step + 1
    const done = nextStep >= 3

    await commitMove({
      nextState: { ...st, step: nextStep, panels: nextPanels } as Record<string, Json>,
      nextTurnUserId: done ? null : partnerId,
      status: done ? 'completed' : 'active',
      pushBody: done
        ? 'Your 3-part Pass the Drawing creature is complete — come see the reveal! 👾'
        : `Part ${step + 1}/3 is drawn — add the next blind section!`,
    })
  }

  async function christenCreature(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!nameInput.trim() || busy) return
    await commitMove({
      nextState: { ...st, creatureName: nameInput.trim() } as Record<string, Json>,
      nextTurnUserId: null,
      status: 'completed',
      silentPush: true,
    })
  }

  if (step < 3 && session.status === 'active') {
    if (!myTurn) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is secretly drawing Part {step + 1} of 3…
          </p>
          <p className="mt-1 text-xs text-muted">No peeking until all three sections stitch together!</p>
        </Card>
      )
    }

    return (
      <Card className="space-y-3">
        <p className="rounded-2xl bg-accent/10 px-3.5 py-2 text-xs font-semibold text-accent">
          {CORPSE_PARTS[step]}
        </p>
        <DrawingCanvas
          busy={busy}
          height={175}
          onSubmitDrawing={(url) => void submitPanel(url)}
          submitLabel={step === 2 ? 'Unveil our creature!' : `Pass seam to ${partnerName}`}
          topSeamDataUrl={step > 0 ? panels[step - 1] : undefined}
        />
      </Card>
    )
  }

  return (
    <Card className="space-y-4 text-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-sage">Grand Reveal</p>
        <h3 className="mt-1 font-display text-xl font-semibold text-ink dark:text-warm-100">
          {creatureName || 'Your stitched masterpiece'}
        </h3>
      </div>

      <div className="mx-auto max-w-[300px] overflow-hidden rounded-2xl border border-black/10 bg-[#fffdf9] shadow-cozy">
        {panels.map((src, idx) =>
          src ? <img alt={`Section ${idx + 1}`} className="block w-full" key={idx} src={src} /> : null,
        )}
      </div>

      {!creatureName && (
        <form className="flex gap-2 text-left" onSubmit={christenCreature}>
          <Input
            containerClassName="flex-1"
            label="Name your creation"
            maxLength={50}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Sir Noodlelegs III"
            value={nameInput}
          />
          <Button busy={busy} className="mt-7 shrink-0" type="submit" variant="secondary">
            Name
          </Button>
        </form>
      )}
    </Card>
  )
}

// ============================================================================
// 18. STORY BUILDER
// ============================================================================
interface StoryEntry {
  authorId: string
  text: string
}

export function StoryBuilderGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const entries = (Array.isArray(st.entries) ? st.entries : []) as StoryEntry[]
  const twists = (Array.isArray(st.twists) ? st.twists : []) as string[]
  const [line, setLine] = useState('')

  const currentTwist = twists[entries.length % Math.max(1, twists.length)]

  async function addSentence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!line.trim() || !myTurn || busy || session.status !== 'active') return
    const nextEntries = [...entries, { authorId: userId, text: line.trim() }]
    setLine('')
    const finished = nextEntries.length >= 8

    await commitMove({
      nextState: { ...st, entries: nextEntries as unknown as Json } as Record<string, Json>,
      nextTurnUserId: finished ? null : partnerId,
      status: finished ? 'completed' : 'active',
      pushBody: finished
        ? 'The final chapter of your shared Story Builder tale is written! 📖'
        : 'A new twist was added to your story — write the next line ♡',
    })
  }

  async function finishEarly() {
    await commitMove({
      nextState: st as Record<string, Json>,
      nextTurnUserId: null,
      status: 'completed',
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-semibold text-accent">Chapter {Math.min(8, entries.length + 1)} of 8</span>
        <span>Alternating sentences</span>
      </div>

      <div className="space-y-2.5 rounded-2xl bg-gradient-to-br from-cream/70 to-card p-4 dark:from-white/5 dark:to-card">
        {entries.length === 0 ? (
          <p className="font-display italic text-muted">Once upon a quiet evening…</p>
        ) : (
          entries.map((entry, idx) => (
            <p className="break-words font-display text-base leading-7 text-ink dark:text-warm-100" key={idx}>
              <span className={entry.authorId === userId ? 'decoration-terracotta/40 underline underline-offset-4' : ''}>
                {entry.text}
              </span>{' '}
              <span className="font-sans text-[10px] uppercase tracking-wider text-muted">
                ({entry.authorId === userId ? 'You' : partnerName})
              </span>
            </p>
          ))
        )}
      </div>

      {session.status === 'active' && myTurn && (
        <form className="space-y-3" onSubmit={addSentence}>
          {currentTwist && (
            <p className="flex items-center gap-1.5 rounded-xl bg-sage/15 px-3 py-2 text-xs text-sage">
              <Sparkles className="h-3.5 w-3.5 shrink-0" /> Optional prompt: {currentTwist}
            </p>
          )}
          <label className="block space-y-1.5 text-sm font-medium text-ink dark:text-warm-100">
            <span>Add 1–2 sentences</span>
            <textarea
              className="min-h-24 w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm font-normal text-ink outline-none focus:border-accent dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
              maxLength={320}
              onChange={(e) => setLine(e.target.value)}
              placeholder="Continue the tale…"
              required
              value={line}
            />
          </label>
          <div className="flex gap-2">
            {entries.length >= 4 && (
              <Button onClick={() => void finishEarly()} type="button" variant="secondary">
                The End
              </Button>
            )}
            <Button busy={busy} className="flex-1" type="submit">
              Pass the pen
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}

// ============================================================================
// 19. THIS OR THAT (7 Preference Pairs)
// ============================================================================
interface TotCard {
  id: string
  left: string
  right: string
}

export function ThisOrThatGame({ session, userId, partnerId, partnerName, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const cards = (Array.isArray(st.cards) ? st.cards : []) as TotCard[]
  const picks = ((st.picks ?? {}) as Record<string, Record<string, 'left' | 'right'>>)
  const myPicks = picks[userId] ?? {}
  const partnerPicks = picks[partnerId] ?? {}

  const nextCard = cards.find((c) => !myPicks[c.id])

  async function chooseSide(side: 'left' | 'right') {
    if (!nextCard || busy || session.status !== 'active') return
    const updatedMine = { ...myPicks, [nextCard.id]: side }
    const nextAll = { ...picks, [userId]: updatedMine }
    const iFinished = Object.keys(updatedMine).length >= cards.length
    const bothFinished = iFinished && Object.keys(partnerPicks).length >= cards.length

    await commitMove({
      nextState: { ...st, picks: nextAll } as Record<string, Json>,
      nextTurnUserId: null,
      status: bothFinished ? 'completed' : 'active',
      silentPush: !iFinished,
      pushBody: bothFinished
        ? 'Your This or That compatibility cards are ready to compare! ⚖️'
        : 'Finished 7 This or That picks — tap yours so we can compare ♡',
    })
  }

  const matchCount = cards.filter((c) => myPicks[c.id] && myPicks[c.id] === partnerPicks[c.id]).length

  return (
    <Card className="space-y-4">
      {nextCard && session.status === 'active' ? (
        <div className="space-y-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Pick {Object.keys(myPicks).length + 1} of {cards.length} — go with your gut!
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              className="rounded-3xl border border-black/5 bg-rose/15 p-6 font-display text-lg font-semibold text-ink transition hover:scale-[1.01] hover:bg-accent hover:text-white dark:border-white/10 dark:text-warm-100"
              disabled={busy}
              onClick={() => void chooseSide('left')}
              type="button"
            >
              {nextCard.left}
            </button>
            <button
              className="rounded-3xl border border-black/5 bg-sage/15 p-6 font-display text-lg font-semibold text-ink transition hover:scale-[1.01] hover:bg-sage hover:text-white dark:border-white/10 dark:text-warm-100"
              disabled={busy}
              onClick={() => void chooseSide('right')}
              type="button"
            >
              {nextCard.right}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {Object.keys(partnerPicks).length >= cards.length ? (
            <>
              <div className="rounded-2xl bg-sage/15 p-3.5 text-center">
                <p className="font-display text-xl font-semibold text-ink dark:text-warm-100">
                  Matched on {matchCount} of {cards.length} ♡
                </p>
              </div>
              {cards.map((c) => {
                const mine = myPicks[c.id]
                const theirs = partnerPicks[c.id]
                const same = mine === theirs
                return (
                  <div className="rounded-2xl bg-black/[0.03] p-3 text-xs dark:bg-white/5" key={c.id}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink dark:text-warm-100">
                        {c.left} <span className="text-muted">vs.</span> {c.right}
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 font-semibold ${same ? 'bg-sage/20 text-sage' : 'bg-rose/20 text-terracotta'}`}>
                        {same ? 'Twins ♡' : 'Opposites'}
                      </span>
                    </div>
                    <p className="mt-1 text-muted">
                      You: {mine === 'left' ? c.left : c.right} • {partnerName}: {theirs === 'left' ? c.left : c.right}
                    </p>
                  </div>
                )
              })}
            </>
          ) : (
            <p className="py-6 text-center text-sm text-muted">
              Your 7 picks are locked! Waiting on {partnerName} ({Object.keys(partnerPicks).length}/{cards.length}) to reveal side-by-side…
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

// ============================================================================
// 20. WOULD YOU RATHER (Pick + Predict Partner)
// ============================================================================
interface WyrCard {
  id: string
  optionA: string
  optionB: string
}

interface WyrAnswer {
  mine: 'A' | 'B'
  guessPartner: 'A' | 'B'
}

export function WouldYouRatherGame({ session, userId, partnerId, partnerName, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const cards = (Array.isArray(st.cards) ? st.cards : []) as WyrCard[]
  const responses = ((st.responses ?? {}) as Record<string, Record<string, WyrAnswer>>)
  const myResp = responses[userId] ?? {}
  const partnerResp = responses[partnerId] ?? {}

  const [draftMine, setDraftMine] = useState<'A' | 'B' | null>(null)
  const nextCard = cards.find((c) => !myResp[c.id])

  async function lockPrediction(guessPartner: 'A' | 'B') {
    if (!nextCard || !draftMine || busy) return
    const updatedMine = { ...myResp, [nextCard.id]: { mine: draftMine, guessPartner } }
    setDraftMine(null)
    const nextAll = { ...responses, [userId]: updatedMine }
    const iDone = Object.keys(updatedMine).length >= cards.length
    const bothDone = iDone && Object.keys(partnerResp).length >= cards.length

    await commitMove({
      nextState: { ...st, responses: nextAll as unknown as Json } as Record<string, Json>,
      nextTurnUserId: null,
      status: bothDone ? 'completed' : 'active',
      silentPush: !iDone,
      pushBody: bothDone
        ? 'Would You Rather answers & partner predictions are ready to reveal! 💭'
        : 'Locked in 5 Would You Rather predictions — see if you can guess mine ♡',
    })
  }

  return (
    <Card className="space-y-4">
      {nextCard && session.status === 'active' ? (
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Round {Object.keys(myResp).length + 1} of {cards.length} —{' '}
            {!draftMine ? 'Step 1: What would YOU rather?' : `Step 2: Which one did ${partnerName} pick?`}
          </p>

          <div className="grid gap-3">
            {(['A', 'B'] as const).map((choice) => {
              const label = choice === 'A' ? nextCard.optionA : nextCard.optionB
              return (
                <button
                  className="rounded-2xl border border-black/5 bg-black/[0.03] p-4 text-left text-sm font-medium text-ink transition hover:bg-accent hover:text-white dark:border-white/10 dark:bg-white/5 dark:text-warm-100"
                  disabled={busy}
                  key={choice}
                  onClick={() => {
                    if (!draftMine) setDraftMine(choice)
                    else void lockPrediction(choice)
                  }}
                  type="button"
                >
                  <strong className="mr-2 font-display">{choice}.</strong> {label}
                </button>
              )
            })}
          </div>
          {draftMine && (
            <p className="text-xs text-muted">
              You chose Option {draftMine}. Now tap what you think {partnerName} chose!
            </p>
          )}
        </div>
      ) : Object.keys(partnerResp).length >= cards.length ? (
        <div className="space-y-3">
          {cards.map((c, idx) => {
            const m = myResp[c.id]
            const p = partnerResp[c.id]
            const iGuessedThem = m?.guessPartner === p?.mine
            const theyGuessedMe = p?.guessPartner === m?.mine
            return (
              <div className="space-y-1.5 rounded-2xl bg-black/[0.03] p-3.5 text-xs dark:bg-white/5" key={c.id}>
                <p className="font-semibold text-ink dark:text-warm-100">
                  #{idx + 1}: A) {c.optionA} • B) {c.optionB}
                </p>
                <p className="text-muted">
                  You picked <strong>{m?.mine}</strong> • {partnerName} picked <strong>{p?.mine}</strong>
                </p>
                <p className="text-sage">
                  {iGuessedThem ? `You read ${partnerName}’s mind! ` : ''}
                  {theyGuessedMe ? `${partnerName} read yours!` : ''}
                  {!iGuessedThem && !theyGuessedMe ? 'Surprised each other!' : ''}
                </p>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted">
          Answers sealed! Waiting on {partnerName} ({Object.keys(partnerResp).length}/{cards.length})…
        </p>
      )}
    </Card>
  )
}

// ============================================================================
// 21. EMOJI MOVIE / SONG CHARADES
// ============================================================================
const QUICK_EMOJIS = ['🎬', '🎵', '❤️', '🌧️', '🚀', '👻', '👑', '🌊', '🍕', '🐕', '🏝️', '🕵️', '🧙', '🦖', '💃', '🌙']

export function EmojiCharadesGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const senderId = String(st.senderId ?? userId)
  const guesserId = String(st.guesserId ?? partnerId)
  const phase = String(st.phase ?? 'composing')
  const topic = String(st.topic ?? 'Movie')
  const emojis = String(st.emojis ?? '')
  const answer = String(st.answer ?? '')
  const hint = String(st.hint ?? '')
  const hintRevealed = Boolean(st.hintRevealed)
  const guesses = (Array.isArray(st.guesses) ? st.guesses : []) as string[]

  const [topicInput, setTopicInput] = useState('Movie')
  const [emojiInput, setEmojiInput] = useState('')
  const [answerInput, setAnswerInput] = useState('')
  const [hintInput, setHintInput] = useState('')
  const [guessInput, setGuessInput] = useState('')

  async function sendClue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!emojiInput.trim() || !answerInput.trim() || busy) return
    await commitMove({
      nextState: {
        ...st,
        phase: 'guessing',
        topic: topicInput,
        emojis: emojiInput.trim(),
        answer: answerInput.trim(),
        hint: hintInput.trim(),
      } as Record<string, Json>,
      nextTurnUserId: guesserId,
      pushBody: `Decode this ${topicInput} in Emoji Charades: ${emojiInput.trim()}`,
    })
  }

  async function makeGuess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!guessInput.trim() || busy || !myTurn) return
    const g = guessInput.trim()
    setGuessInput('')
    const nextGuesses = [...guesses, g]
    const normAns = normalizeAnswer(answer)
    const normG = normalizeAnswer(g)
    const solved = normG === normAns || (normAns.length >= 5 && normG.includes(normAns))

    await commitMove({
      nextState: { ...st, guesses: nextGuesses } as Record<string, Json>,
      nextTurnUserId: solved ? null : guesserId,
      status: solved ? 'completed' : 'active',
      winnerUserId: solved ? guesserId : null,
      silentPush: !solved,
      pushBody: solved ? `Cracked your Emoji Charades: "${answer}"! 🎭` : undefined,
    })
  }

  if (phase === 'composing') {
    if (userId !== senderId) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is stringing emojis together…
          </p>
        </Card>
      )
    }

    return (
      <Card>
        <form className="space-y-4" onSubmit={sendClue}>
          <div className="flex flex-wrap gap-1.5">
            {['Movie', 'Song', 'TV Show', 'Book', 'Our Memory'].map((t) => (
              <button
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  topicInput === t ? 'bg-accent text-white' : 'bg-black/[0.04] text-muted dark:bg-white/10'
                }`}
                key={t}
                onClick={() => setTopicInput(t)}
                type="button"
              >
                {t}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Input
              label="Emoji clue sequence"
              maxLength={40}
              onChange={(e) => setEmojiInput(e.target.value)}
              placeholder="🦁👑🌅"
              required
              value={emojiInput}
            />
            <div className="flex flex-wrap gap-1">
              {QUICK_EMOJIS.map((em) => (
                <button
                  className="rounded-lg bg-black/[0.04] px-2 py-1 text-base hover:bg-accent/15 dark:bg-white/10"
                  key={em}
                  onClick={() => setEmojiInput((curr) => curr + em)}
                  type="button"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Secret title / answer"
            maxLength={80}
            onChange={(e) => setAnswerInput(e.target.value)}
            placeholder="The Lion King"
            required
            value={answerInput}
          />
          <Input
            label="Optional backup hint"
            maxLength={80}
            onChange={(e) => setHintInput(e.target.value)}
            placeholder="1994 animated classic"
            value={hintInput}
          />
          <Button busy={busy} className="w-full" type="submit">
            Send Emoji Charade
          </Button>
        </form>
      </Card>
    )
  }

  return (
    <Card className="space-y-4 text-center">
      <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
        {topic}
      </span>
      <p className="py-3 text-4xl tracking-widest">{emojis}</p>

      {(userId === senderId || session.status === 'completed') && (
        <p className="text-xs text-sage">
          Answer: <strong>{answer}</strong>
        </p>
      )}

      {hint && (hintRevealed || userId === senderId) && (
        <p className="text-xs text-muted">Hint: {hint}</p>
      )}

      {guesses.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {guesses.map((g, idx) => (
            <span className="rounded-full bg-black/[0.05] px-3 py-1 text-xs text-muted dark:bg-white/10" key={idx}>
              “{g}”
            </span>
          ))}
        </div>
      )}

      {session.status === 'active' && userId === guesserId && (
        <form className="space-y-3 text-left" onSubmit={makeGuess}>
          <Input
            label="Decode the title"
            maxLength={80}
            onChange={(e) => setGuessInput(e.target.value)}
            placeholder="Your guess…"
            required
            value={guessInput}
          />
          <div className="flex gap-2">
            {hint && !hintRevealed && (
              <Button
                onClick={() =>
                  void commitMove({
                    nextState: { ...st, hintRevealed: true } as Record<string, Json>,
                    nextTurnUserId: guesserId,
                    silentPush: true,
                  })
                }
                type="button"
                variant="secondary"
              >
                <Eye className="h-4 w-4" /> Peek hint
              </Button>
            )}
            <Button busy={busy} className="flex-1" type="submit">
              Guess
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}

// ============================================================================
// 22. ROCK PAPER SCISSORS (Best of 5 Blind Commit & Reveal)
// ============================================================================
type RpsThrow = 'rock' | 'paper' | 'scissors'

interface RpsRoundLog {
  p1Throw: RpsThrow
  p2Throw: RpsThrow
  winnerId: string | null
}

const RPS_META: Record<RpsThrow, { emoji: string; label: string; beats: RpsThrow }> = {
  rock: { emoji: '🪨', label: 'Rock', beats: 'scissors' },
  paper: { emoji: '📜', label: 'Paper', beats: 'rock' },
  scissors: { emoji: '✂️', label: 'Scissors', beats: 'paper' },
}

export function RockPaperScissorsGame({ session, userId, partnerId, partnerName, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const p2 = userId === p1 ? partnerId : userId
  const commits = ((st.commits ?? {}) as Record<string, RpsThrow>)
  const rounds = (Array.isArray(st.rounds) ? st.rounds : []) as RpsRoundLog[]
  const scores = ((st.scores ?? {}) as Record<string, number>)

  const myCommit = commits[userId]
  const partnerCommitted = Boolean(commits[partnerId])

  async function lockThrow(choice: RpsThrow) {
    if (busy || myCommit || session.status !== 'active') return
    const nextCommits = { ...commits, [userId]: choice }

    if (!nextCommits[partnerId]) {
      await commitMove({
        nextState: { ...st, commits: nextCommits } as Record<string, Json>,
        nextTurnUserId: null,
        pushBody: `Round ${rounds.length + 1} throw locked in — pick Rock, Paper, or Scissors! ✌️`,
      })
      return
    }

    // Both committed — resolve clash!
    const t1 = nextCommits[p1]
    const t2 = nextCommits[p2]
    let roundWinner: string | null = null
    if (RPS_META[t1].beats === t2) roundWinner = p1
    else if (RPS_META[t2].beats === t1) roundWinner = p2

    const nextScores = { ...scores }
    if (roundWinner) {
      nextScores[roundWinner] = (nextScores[roundWinner] ?? 0) + 1
    }
    const nextRounds = [...rounds, { p1Throw: t1, p2Throw: t2, winnerId: roundWinner }]
    const matchWinner =
      (nextScores[p1] ?? 0) >= 3 ? p1 : (nextScores[p2] ?? 0) >= 3 ? p2 : null

    await commitMove({
      nextState: {
        ...st,
        commits: {},
        rounds: nextRounds as unknown as Json,
        scores: nextScores,
      } as Record<string, Json>,
      nextTurnUserId: null,
      status: matchWinner ? 'completed' : 'active',
      winnerUserId: matchWinner,
      pushBody: matchWinner
        ? 'Rock Paper Scissors Best-of-5 match finished!'
        : `Round ${nextRounds.length} clashed! Lock in your next throw ✌️`,
    })
  }

  return (
    <Card className="space-y-4 text-center">
      <div className="flex items-center justify-around rounded-2xl bg-black/[0.03] py-3 text-sm font-semibold dark:bg-white/5">
        <span className="text-terracotta">You: {scores[userId] ?? 0} / 3</span>
        <span className="text-xs text-muted">First to 3 wins</span>
        <span className="text-sage">{partnerName}: {scores[partnerId] ?? 0} / 3</span>
      </div>

      {session.status === 'active' && (
        <div className="space-y-3">
          {myCommit ? (
            <p className="py-4 text-sm text-muted">
              You locked in <strong>{RPS_META[myCommit].emoji} {RPS_META[myCommit].label}</strong>! Waiting on {partnerName}…
            </p>
          ) : (
            <>
              <p className="text-xs text-muted">
                {partnerCommitted
                  ? `${partnerName} has locked in blindly — throw yours to reveal!`
                  : 'Choices stay secret until both of you lock in.'}
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {(['rock', 'paper', 'scissors'] as RpsThrow[]).map((choice) => (
                  <button
                    className="flex flex-col items-center gap-1.5 rounded-2xl bg-black/[0.04] py-4 transition hover:bg-accent hover:text-white dark:bg-white/10"
                    disabled={busy}
                    key={choice}
                    onClick={() => void lockThrow(choice)}
                    type="button"
                  >
                    <span className="text-3xl">{RPS_META[choice].emoji}</span>
                    <span className="text-xs font-semibold">{RPS_META[choice].label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {rounds.length > 0 && (
        <div className="space-y-1.5 pt-1 text-xs">
          {[...rounds].reverse().map((r, idx) => {
            const myT = userId === p1 ? r.p1Throw : r.p2Throw
            const theirT = userId === p1 ? r.p2Throw : r.p1Throw
            return (
              <div
                className="flex items-center justify-between rounded-xl bg-black/[0.025] px-3.5 py-2 dark:bg-white/[0.04]"
                key={idx}
              >
                <span>You {RPS_META[myT].emoji}</span>
                <span className="font-semibold text-accent">
                  {r.winnerId === null
                    ? 'Tie!'
                    : r.winnerId === userId
                      ? 'You won round'
                      : `${partnerName} won round`}
                </span>
                <span>{RPS_META[theirT].emoji} {partnerName}</span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
