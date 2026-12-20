import { useState, type FormEvent } from 'react'
import { Check, Delete, Shuffle } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Input } from '../../../components/ui/Input'
import type { Json } from '../../../lib/database.types'
import type { GameRendererProps } from './BoardStrategyGames'
import { FIVE_LETTER_WORDS, type TriviaQuestionItem } from './wordBanks'

// ============================================================================
// 9. WORD DUEL (Wordle-style 5-letter duel)
// ============================================================================
type LetterGrade = 'exact' | 'present' | 'absent'

function evaluateWordleGuess(secret: string, guess: string): LetterGrade[] {
  const result: LetterGrade[] = Array(5).fill('absent') as LetterGrade[]
  const remaining = secret.split('')

  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === secret[i]) {
      result[i] = 'exact'
      remaining[i] = ''
    }
  }
  for (let i = 0; i < 5; i += 1) {
    if (result[i] === 'exact') continue
    const foundIdx = remaining.indexOf(guess[i])
    if (foundIdx !== -1) {
      result[i] = 'present'
      remaining[foundIdx] = ''
    }
  }
  return result
}

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
]

export function WordDuelGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const setterId = String(st.setterId ?? userId)
  const guesserId = String(st.guesserId ?? partnerId)
  const phase = String(st.phase ?? 'setting')
  const secretWord = String(st.secretWord ?? '')
  const guesses = (Array.isArray(st.guesses) ? st.guesses : []) as string[]

  const [secretInput, setSecretInput] = useState('')
  const [draftGuess, setDraftGuess] = useState('')

  async function lockSecret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = secretInput.trim().toUpperCase().replace(/[^A-Z]/g, '')
    if (clean.length !== 5 || busy) return
    await commitMove({
      nextState: { ...st, phase: 'guessing', secretWord: clean, guesses: [] } as Record<string, Json>,
      nextTurnUserId: guesserId,
      pushBody: `A secret 5-letter Word Duel is waiting for your 6 guesses ♡`,
    })
  }

  function rollRandomSecret() {
    const pick = FIVE_LETTER_WORDS[Math.floor(Math.random() * FIVE_LETTER_WORDS.length)] ?? 'HEART'
    setSecretInput(pick)
  }

  async function submitGuess() {
    if (draftGuess.length !== 5 || busy || !myTurn || phase !== 'guessing') return
    const nextGuesses = [...guesses, draftGuess]
    const won = draftGuess === secretWord
    const outOfTries = nextGuesses.length >= 6 && !won
    setDraftGuess('')

    await commitMove({
      nextState: { ...st, guesses: nextGuesses } as Record<string, Json>,
      nextTurnUserId: won || outOfTries ? null : guesserId,
      status: won || outOfTries ? 'completed' : 'active',
      winnerUserId: won ? guesserId : outOfTries ? setterId : null,
      silentPush: !won && !outOfTries,
    })
  }

  if (phase === 'setting') {
    if (userId !== setterId) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is picking a secret 5-letter word…
          </p>
          <p className="mt-1 text-xs text-muted">You’ll get 6 tries as soon as they lock it in.</p>
        </Card>
      )
    }

    return (
      <Card>
        <form className="space-y-4" onSubmit={lockSecret}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink dark:text-warm-100">
              Choose a 5-letter word for {partnerName}
            </p>
            <button
              className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
              onClick={rollRandomSecret}
              type="button"
            >
              <Shuffle className="h-3 w-3" /> Surprise word
            </button>
          </div>
          <Input
            autoCapitalize="characters"
            autoComplete="off"
            label="5-letter English word"
            maxLength={5}
            onChange={(e) => setSecretInput(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            placeholder="HEART"
            required
            value={secretInput}
          />
          <Button busy={busy} className="w-full" disabled={secretInput.length !== 5} type="submit">
            Send secret word
          </Button>
        </form>
      </Card>
    )
  }

  const keyGrades = new Map<string, LetterGrade>()
  for (const g of guesses) {
    const grades = evaluateWordleGuess(secretWord, g)
    g.split('').forEach((ch, i) => {
      const prev = keyGrades.get(ch)
      const curr = grades[i]
      if (curr === 'exact' || (curr === 'present' && prev !== 'exact') || (!prev && curr === 'absent')) {
        keyGrades.set(ch, curr)
      }
    })
  }

  const isGuesser = userId === guesserId
  const showSecret = userId === setterId || session.status === 'completed'

  return (
    <Card className="space-y-4">
      {showSecret && (
        <div className="rounded-2xl bg-black/[0.03] px-3.5 py-2 text-center text-xs text-muted dark:bg-white/5">
          Secret word: <strong className="tracking-widest text-ink dark:text-warm-100">{secretWord}</strong>
        </div>
      )}

      {/* 6x5 Board */}
      <div className="mx-auto grid max-w-[270px] gap-1.5">
        {Array.from({ length: 6 }, (_, rowIdx) => {
          const submitted = guesses[rowIdx]
          const isCurrentDraft = !submitted && rowIdx === guesses.length && isGuesser && session.status === 'active'
          const letters = (submitted ?? (isCurrentDraft ? draftGuess : '')).padEnd(5, ' ').split('')
          const grades = submitted ? evaluateWordleGuess(secretWord, submitted) : null

          return (
            <div className="grid grid-cols-5 gap-1.5" key={rowIdx}>
              {letters.map((ch, colIdx) => {
                const grade = grades?.[colIdx]
                const bg =
                  grade === 'exact'
                    ? 'bg-sage text-white border-sage'
                    : grade === 'present'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : grade === 'absent'
                        ? 'bg-stone-500/75 text-white border-transparent'
                        : 'border-stone-300 bg-card text-ink dark:border-white/15 dark:text-warm-100'

                return (
                  <div
                    className={`grid aspect-square place-items-center rounded-xl border text-lg font-bold ${bg}`}
                    key={colIdx}
                  >
                    {ch.trim()}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {/* On-screen Keyboard for Guesser */}
      {isGuesser && session.status === 'active' && (
        <div className="space-y-1.5 pt-2">
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div className="flex justify-center gap-1" key={rIdx}>
              {rIdx === 2 && (
                <button
                  className="rounded-xl bg-accent px-2.5 py-2.5 text-xs font-bold text-white disabled:opacity-40"
                  disabled={draftGuess.length !== 5 || busy}
                  onClick={() => void submitGuess()}
                  type="button"
                >
                  <Check className="h-4 w-4" />
                </button>
              )}
              {row.map((letter) => {
                const g = keyGrades.get(letter)
                const cls =
                  g === 'exact'
                    ? 'bg-sage text-white'
                    : g === 'present'
                      ? 'bg-amber-500 text-white'
                      : g === 'absent'
                        ? 'bg-black/20 text-muted dark:bg-white/5'
                        : 'bg-black/[0.05] text-ink dark:bg-white/10 dark:text-warm-100'
                return (
                  <button
                    className={`min-w-[1.85rem] flex-1 rounded-xl py-2.5 text-xs font-bold transition sm:max-w-[2.4rem] ${cls}`}
                    key={letter}
                    onClick={() => setDraftGuess((curr) => (curr.length < 5 ? curr + letter : curr))}
                    type="button"
                  >
                    {letter}
                  </button>
                )
              })}
              {rIdx === 2 && (
                <button
                  aria-label="Backspace"
                  className="rounded-xl bg-black/[0.06] px-2.5 py-2.5 text-ink dark:bg-white/10 dark:text-warm-100"
                  onClick={() => setDraftGuess((curr) => curr.slice(0, -1))}
                  type="button"
                >
                  <Delete className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// ============================================================================
// 10. HANGMAN (8-Petal Cozy Flower Edition)
// ============================================================================
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export function HangmanGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const setterId = String(st.setterId ?? userId)
  const guesserId = String(st.guesserId ?? partnerId)
  const phase = String(st.phase ?? 'setting')
  const phrase = String(st.phrase ?? '')
  const hint = String(st.hint ?? '')
  const guessedLetters = (Array.isArray(st.guessedLetters) ? st.guessedLetters : []) as string[]
  const wrongCount = Number(st.wrongCount ?? 0)

  const [phraseInput, setPhraseInput] = useState('')
  const [hintInput, setHintInput] = useState('')

  async function savePhrase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = phraseInput.trim().toUpperCase().replace(/[^A-Z0-9 '’-]/g, '')
    if (!/[A-Z]/.test(clean) || busy) return
    await commitMove({
      nextState: {
        ...st,
        phase: 'guessing',
        phrase: clean,
        hint: hintInput.trim(),
        guessedLetters: [],
        wrongCount: 0,
      } as Record<string, Json>,
      nextTurnUserId: guesserId,
      pushBody: `A secret phrase is waiting in Petal Hangman${hintInput.trim() ? ` (Hint: ${hintInput.trim()})` : ''} ♡`,
    })
  }

  async function pickLetter(letter: string) {
    if (!myTurn || busy || userId !== guesserId || session.status !== 'active') return
    if (guessedLetters.includes(letter)) return

    const nextGuessed = [...guessedLetters, letter]
    const isHit = phrase.includes(letter)
    const nextWrong = isHit ? wrongCount : wrongCount + 1

    const allRevealed = phrase
      .split('')
      .every((ch) => !/[A-Z]/.test(ch) || nextGuessed.includes(ch))
    const lost = nextWrong >= 8 && !allRevealed

    await commitMove({
      nextState: {
        ...st,
        guessedLetters: nextGuessed,
        wrongCount: nextWrong,
      } as Record<string, Json>,
      nextTurnUserId: allRevealed || lost ? null : guesserId,
      status: allRevealed || lost ? 'completed' : 'active',
      winnerUserId: allRevealed ? guesserId : lost ? setterId : null,
      silentPush: !allRevealed && !lost,
    })
  }

  if (phase === 'setting') {
    if (userId !== setterId) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is planting a secret phrase…
          </p>
        </Card>
      )
    }

    return (
      <Card>
        <form className="space-y-4" onSubmit={savePhrase}>
          <Input
            label={`Secret word or short phrase for ${partnerName}`}
            maxLength={42}
            onChange={(e) => setPhraseInput(e.target.value)}
            placeholder="MIDNIGHT PANCAKES"
            required
            value={phraseInput}
          />
          <Input
            label="Gentle hint (optional)"
            maxLength={80}
            onChange={(e) => setHintInput(e.target.value)}
            placeholder="Our favorite rainy-night snack"
            value={hintInput}
          />
          <Button busy={busy} className="w-full" type="submit">
            Start Petal Hangman
          </Button>
        </form>
      </Card>
    )
  }

  const petalsRemaining = Math.max(0, 8 - wrongCount)
  const revealAll = userId === setterId || session.status === 'completed'

  return (
    <Card className="space-y-4 text-center">
      {/* Cozy 8-petal daisy SVG */}
      <div className="flex flex-col items-center">
        <svg aria-label={`${petalsRemaining} petals left`} className="h-28 w-28" viewBox="0 0 120 120">
          {Array.from({ length: 8 }, (_, idx) => {
            const active = idx < petalsRemaining
            return (
              <ellipse
                cx={60}
                cy={26}
                fill={active ? '#d99b9c' : 'rgba(130,122,115,0.16)'}
                key={idx}
                rx={11}
                ry={22}
                transform={`rotate(${idx * 45} 60 60)`}
              />
            )
          })}
          <circle cx={60} cy={60} fill="#bd705d" r={16} />
        </svg>
        <p className="text-xs text-muted">{petalsRemaining} of 8 petals remaining</p>
        {hint && (
          <p className="mt-1 rounded-full bg-sage/15 px-3 py-0.5 text-xs font-medium text-sage">
            Hint: {hint}
          </p>
        )}
      </div>

      {/* Phrase Display */}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-2 py-2">
        {phrase.split(' ').map((word, wIdx) => (
          <div className="flex gap-1" key={wIdx}>
            {word.split('').map((ch, cIdx) => {
              const isAlpha = /[A-Z]/.test(ch)
              const shown = !isAlpha || guessedLetters.includes(ch) || revealAll
              return (
                <span
                  className="grid h-9 w-7 place-items-center rounded-lg border-b-2 border-accent/50 bg-black/[0.03] font-display text-base font-bold text-ink dark:bg-white/5 dark:text-warm-100"
                  key={cIdx}
                >
                  {shown ? ch : ''}
                </span>
              )
            })}
          </div>
        ))}
      </div>

      {userId === guesserId && session.status === 'active' && (
        <div className="mx-auto grid max-w-sm grid-cols-7 gap-1.5 pt-2">
          {ALPHABET.map((letter) => {
            const used = guessedLetters.includes(letter)
            const hit = used && phrase.includes(letter)
            return (
              <button
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  hit
                    ? 'bg-sage text-white'
                    : used
                      ? 'bg-black/10 text-muted opacity-45 dark:bg-white/5'
                      : 'bg-black/[0.05] text-ink hover:bg-accent hover:text-white dark:bg-white/10 dark:text-warm-100'
                }`}
                disabled={used || busy}
                key={letter}
                onClick={() => void pickLetter(letter)}
                type="button"
              >
                {letter}
              </button>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// ============================================================================
// 11. WORD CHAIN
// ============================================================================
export function WordChainGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const words = (Array.isArray(st.words) ? st.words : []) as string[]
  const authors = (Array.isArray(st.authors) ? st.authors : []) as string[]

  const [input, setInput] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const lastWord = words.length > 0 ? words[words.length - 1] : null
  const requiredStart = lastWord ? lastWord[lastWord.length - 1] : null

  async function addWord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!myTurn || busy || session.status !== 'active') return
    const clean = input.trim().toUpperCase().replace(/[^A-Z]/g, '')
    if (clean.length < 3) {
      setLocalError('Use at least 3 letters.')
      return
    }
    if (requiredStart && clean[0] !== requiredStart) {
      setLocalError(`Must start with "${requiredStart}"!`)
      return
    }
    if (words.includes(clean)) {
      setLocalError(`"${clean}" was already used in this chain!`)
      return
    }
    setLocalError(null)
    setInput('')

    await commitMove({
      nextState: {
        ...st,
        words: [...words, clean],
        authors: [...authors, userId],
      } as Record<string, Json>,
      nextTurnUserId: partnerId,
      pushBody: `Word Chain (${words.length + 1}): "${clean}" — your word starts with "${clean[clean.length - 1]}"!`,
    })
  }

  async function wrapChain() {
    await commitMove({
      nextState: st as Record<string, Json>,
      nextTurnUserId: null,
      status: 'completed',
      winnerUserId: null,
      pushBody: `Our Word Chain reached ${words.length} words together ♡`,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="rounded-full bg-sage/15 px-3 py-1 font-semibold text-sage">
          Chain length: {words.length}
        </span>
        {requiredStart && (
          <span className="font-semibold text-accent">
            Next letter: “{requiredStart}”
          </span>
        )}
      </div>

      {words.length > 0 ? (
        <div className="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto rounded-2xl bg-black/[0.03] p-3 dark:bg-white/5">
          {words.map((w, idx) => {
            const mine = authors[idx] === userId
            return (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  mine ? 'bg-terracotta/15 text-terracotta' : 'bg-sage/20 text-sage'
                }`}
                key={`${w}-${idx}`}
              >
                {w.slice(0, -1)}
                <strong className="underline">{w.slice(-1)}</strong>
              </span>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-muted">Start the chain with any cozy word!</p>
      )}

      {session.status === 'active' && myTurn && (
        <form className="space-y-3" onSubmit={addWord}>
          <Input
            autoCapitalize="characters"
            autoComplete="off"
            label={requiredStart ? `Word starting with "${requiredStart}"` : 'First word'}
            maxLength={24}
            onChange={(e) => setInput(e.target.value)}
            placeholder={requiredStart ? `${requiredStart}…` : 'STARLIGHT'}
            required
            value={input}
          />
          {localError && <p className="text-xs font-medium text-red-600">{localError}</p>}
          <div className="flex gap-2">
            {words.length >= 6 && (
              <Button onClick={() => void wrapChain()} type="button" variant="secondary">
                Celebrate {words.length}-word chain
              </Button>
            )}
            <Button busy={busy} className="flex-1" type="submit">
              Link word
            </Button>
          </div>
        </form>
      )}

      {session.status === 'active' && !myTurn && (
        <p className="text-center text-xs text-muted">
          Waiting for {partnerName} to play a word starting with “{requiredStart ?? 'any letter'}”…
        </p>
      )}
    </Card>
  )
}

// ============================================================================
// 12. 20 QUESTIONS
// ============================================================================
interface QaEntry {
  question: string
  answer: string
}

const Q20_CATEGORIES = ['Person / Character', 'Place', 'Food / Drink', 'Object', 'Our Memory']

export function TwentyQuestionsGame({ session, userId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const thinkerId = String(st.thinkerId ?? userId)
  const guesserId = String(st.guesserId ?? '')
  const phase = String(st.phase ?? 'setup')
  const secret = String(st.secret ?? '')
  const category = String(st.category ?? 'Object')
  const qa = (Array.isArray(st.qa) ? st.qa : []) as QaEntry[]
  const pendingQuestion = typeof st.pendingQuestion === 'string' ? st.pendingQuestion : null

  const [secretInput, setSecretInput] = useState('')
  const [catInput, setCatInput] = useState(Q20_CATEGORIES[0])
  const [questionInput, setQuestionInput] = useState('')
  const [guessInput, setGuessInput] = useState('')
  const [guessMode, setGuessMode] = useState(false)

  async function lockSecret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!secretInput.trim() || busy) return
    await commitMove({
      nextState: {
        ...st,
        phase: 'playing',
        secret: secretInput.trim(),
        category: catInput,
      } as Record<string, Json>,
      nextTurnUserId: guesserId,
      pushBody: `20 Questions ready! Category: ${catInput} — ask Question #1 ♡`,
    })
  }

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!questionInput.trim() || busy || !myTurn) return
    const q = questionInput.trim()
    setQuestionInput('')
    await commitMove({
      nextState: { ...st, pendingQuestion: q } as Record<string, Json>,
      nextTurnUserId: thinkerId,
      pushBody: `Question #${qa.length + 1}: "${q}"`,
    })
  }

  async function answerPending(reply: string) {
    if (!pendingQuestion || busy || !myTurn) return
    const nextQa = [...qa, { question: pendingQuestion, answer: reply }]
    const exhausted = nextQa.length >= 20
    await commitMove({
      nextState: {
        ...st,
        qa: nextQa as unknown as Json,
        pendingQuestion: null,
      } as Record<string, Json>,
      nextTurnUserId: exhausted ? null : guesserId,
      status: exhausted ? 'completed' : 'active',
      winnerUserId: exhausted ? thinkerId : null,
      pushBody: `Answer: "${reply}" (${20 - nextQa.length} questions left)`,
    })
  }

  async function submitFinalGuess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!guessInput.trim() || busy || !myTurn) return
    const rawGuess = guessInput.trim()
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
    const isMatch = norm(rawGuess) === norm(secret) || (norm(secret).length >= 4 && norm(rawGuess).includes(norm(secret)))
    setGuessInput('')

    if (isMatch) {
      await commitMove({
        nextState: {
          ...st,
          qa: [...qa, { question: `Final guess: ${rawGuess}`, answer: 'Solved! 🎉' }] as unknown as Json,
          pendingQuestion: null,
        } as Record<string, Json>,
        nextTurnUserId: null,
        status: 'completed',
        winnerUserId: guesserId,
        pushBody: `Nailed 20 Questions! Guessed "${secret}" in ${qa.length + 1} tries!`,
      })
    } else {
      const nextQa = [...qa, { question: `Guessed: "${rawGuess}"`, answer: 'Not quite!' }]
      const exhausted = nextQa.length >= 20
      await commitMove({
        nextState: { ...st, qa: nextQa as unknown as Json } as Record<string, Json>,
        nextTurnUserId: exhausted ? null : guesserId,
        status: exhausted ? 'completed' : 'active',
        winnerUserId: exhausted ? thinkerId : null,
        silentPush: !exhausted,
      })
    }
  }

  if (phase === 'setup') {
    if (userId !== thinkerId) {
      return (
        <Card className="py-8 text-center">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            {partnerName} is thinking of something secret…
          </p>
        </Card>
      )
    }

    return (
      <Card>
        <form className="space-y-4" onSubmit={lockSecret}>
          <div className="flex flex-wrap gap-1.5">
            {Q20_CATEGORIES.map((c) => (
              <button
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  catInput === c ? 'bg-accent text-white' : 'bg-black/[0.04] text-muted dark:bg-white/10'
                }`}
                key={c}
                onClick={() => setCatInput(c)}
                type="button"
              >
                {c}
              </button>
            ))}
          </div>
          <Input
            label="What are you thinking of?"
            maxLength={60}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="Eiffel Tower / Cinnamon roll / Paddington"
            required
            value={secretInput}
          />
          <Button busy={busy} className="w-full" type="submit">
            Lock it in for {partnerName}
          </Button>
        </form>
      </Card>
    )
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="rounded-full bg-sage/15 px-3 py-1 font-semibold text-sage">
          Category: {category}
        </span>
        <span className="text-muted">{qa.length} / 20 used</span>
      </div>

      {(userId === thinkerId || session.status === 'completed') && (
        <div className="rounded-2xl bg-black/[0.03] px-3.5 py-2 text-xs text-muted dark:bg-white/5">
          Secret answer: <strong className="text-ink dark:text-warm-100">{secret}</strong>
        </div>
      )}

      {qa.length > 0 && (
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {qa.map((entry, idx) => (
            <div
              className="flex items-center justify-between gap-2 rounded-2xl bg-black/[0.03] px-3.5 py-2.5 text-xs dark:bg-white/5"
              key={idx}
            >
              <span className="text-ink dark:text-warm-100">
                <strong>#{idx + 1}</strong> {entry.question}
              </span>
              <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-0.5 font-semibold text-accent">
                {entry.answer}
              </span>
            </div>
          ))}
        </div>
      )}

      {pendingQuestion && (
        <div className="space-y-3 rounded-2xl border border-accent/30 bg-accent/[0.06] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Question #{qa.length + 1}
          </p>
          <p className="font-display text-base text-ink dark:text-warm-100">“{pendingQuestion}”</p>
          {userId === thinkerId && myTurn ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {['Yes', 'No', 'Sometimes', 'So close!'].map((ans) => (
                <Button
                  busy={busy}
                  className="min-h-10 py-2 text-xs"
                  key={ans}
                  onClick={() => void answerPending(ans)}
                  type="button"
                  variant={ans === 'Yes' ? 'primary' : 'secondary'}
                >
                  {ans}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">Waiting on {partnerName}’s answer…</p>
          )}
        </div>
      )}

      {session.status === 'active' && userId === guesserId && myTurn && !pendingQuestion && (
        <div className="space-y-3">
          <div className="flex gap-2 text-xs">
            <button
              className={`rounded-full px-3 py-1 font-semibold ${!guessMode ? 'bg-accent text-white' : 'bg-black/[0.04] text-muted dark:bg-white/10'}`}
              onClick={() => setGuessMode(false)}
              type="button"
            >
              Ask Yes/No question
            </button>
            <button
              className={`rounded-full px-3 py-1 font-semibold ${guessMode ? 'bg-sage text-white' : 'bg-black/[0.04] text-muted dark:bg-white/10'}`}
              onClick={() => setGuessMode(true)}
              type="button"
            >
              Guess the secret!
            </button>
          </div>

          {guessMode ? (
            <form className="space-y-3" onSubmit={submitFinalGuess}>
              <Input
                label="Your guess"
                maxLength={60}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="Type what you think it is…"
                required
                value={guessInput}
              />
              <Button busy={busy} className="w-full" type="submit">
                Submit guess
              </Button>
            </form>
          ) : (
            <form className="space-y-3" onSubmit={askQuestion}>
              <Input
                label={`Question #${qa.length + 1}`}
                maxLength={140}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Can it fit inside a backpack?"
                required
                value={questionInput}
              />
              <Button busy={busy} className="w-full" type="submit">
                Send question
              </Button>
            </form>
          )}
        </div>
      )}
    </Card>
  )
}

// ============================================================================
// 13. ANAGRAMS SCRAMBLE
// ============================================================================
interface AnagramRound {
  word: string
  clue: string
  scrambled: string
}

export function AnagramsGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const round = Number(st.round ?? 0)
  const rounds = (Array.isArray(st.rounds) ? st.rounds : []) as AnagramRound[]
  const solvedBy = (Array.isArray(st.solvedBy) ? st.solvedBy : []) as string[]

  const [guess, setGuess] = useState('')
  const [shake, setShake] = useState(false)

  const current = rounds[round]

  async function trySolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!current || !myTurn || busy || session.status !== 'active') return
    if (guess.trim().toUpperCase() !== current.word) {
      setShake(true)
      window.setTimeout(() => setShake(false), 450)
      return
    }
    setGuess('')
    const nextRound = round + 1
    const finished = nextRound >= rounds.length
    await commitMove({
      nextState: {
        ...st,
        round: nextRound,
        solvedBy: [...solvedBy, userId],
      } as Record<string, Json>,
      nextTurnUserId: finished ? null : partnerId,
      status: finished ? 'completed' : 'active',
      winnerUserId: null,
      pushBody: finished
        ? `Unscrambled all ${rounds.length} Anagrams together!`
        : `Solved "${current.word}"! Round ${nextRound + 1} is ready for you ♡`,
    })
  }

  return (
    <Card className="space-y-4 text-center">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Co-op streak: {solvedBy.length} / {rounds.length}</span>
        <span>{session.status === 'completed' ? 'All unscrambled!' : `Round ${round + 1} of ${rounds.length}`}</span>
      </div>

      {current && session.status === 'active' ? (
        <>
          <div className="flex flex-wrap justify-center gap-1.5 py-2">
            {current.scrambled.split('').map((ch, idx) => (
              <span
                className="grid h-11 w-10 place-items-center rounded-2xl bg-accent/15 font-display text-xl font-bold text-accent"
                key={idx}
              >
                {ch}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted">Clue: {current.clue}</p>

          {myTurn ? (
            <form className="space-y-3 text-left" onSubmit={trySolve}>
              <Input
                autoCapitalize="characters"
                autoComplete="off"
                className={shake ? 'border-red-500' : ''}
                label="Unscrambled word"
                maxLength={current.word.length}
                onChange={(e) => setGuess(e.target.value.toUpperCase())}
                placeholder={`${current.word.length} letters`}
                required
                value={guess}
              />
              <Button busy={busy} className="w-full" type="submit">
                Check word
              </Button>
            </form>
          ) : (
            <p className="text-xs text-muted">Waiting on {partnerName} to unscramble Round {round + 1}…</p>
          )}
        </>
      ) : (
        <div className="space-y-2 py-3">
          <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
            Solved words together ♡
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {rounds.map((r) => (
              <span className="rounded-full bg-sage/15 px-3 py-1 text-xs font-semibold text-sage" key={r.word}>
                {r.word}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

// ============================================================================
// 14. MEMORY MATCH (16-Card Shared Deck)
// ============================================================================
export function MemoryMatchGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const deck = (Array.isArray(st.deck) ? st.deck : []) as string[]
  const matched = (Array.isArray(st.matched) ? st.matched : Array(16).fill(false)) as boolean[]
  const firstPick = typeof st.firstPick === 'number' ? st.firstPick : null
  const lastReveal = (Array.isArray(st.lastReveal) ? st.lastReveal : null) as [number, number] | null
  const scores = ((st.scores ?? {}) as Record<string, number>)

  async function flipCard(idx: number) {
    if (!myTurn || busy || session.status !== 'active') return
    if (matched[idx] || firstPick === idx) return

    if (firstPick === null) {
      await commitMove({
        nextState: { ...st, firstPick: idx, lastReveal: null } as Record<string, Json>,
        nextTurnUserId: userId,
        silentPush: true,
      })
      return
    }

    const isPair = deck[firstPick] === deck[idx]
    const nextMatched = [...matched]
    const nextScores = { ...scores }

    if (isPair) {
      nextMatched[firstPick] = true
      nextMatched[idx] = true
      nextScores[userId] = (nextScores[userId] ?? 0) + 1
    }

    const finished = nextMatched.every(Boolean)
    let winnerId: string | null = null
    if (finished) {
      const sMe = nextScores[userId] ?? 0
      const sPartner = nextScores[partnerId] ?? 0
      if (sMe > sPartner) winnerId = userId
      else if (sPartner > sMe) winnerId = partnerId
    }

    await commitMove({
      nextState: {
        ...st,
        matched: nextMatched,
        firstPick: null,
        lastReveal: isPair ? null : [firstPick, idx],
        scores: nextScores,
      } as Record<string, Json>,
      nextTurnUserId: finished ? null : isPair ? userId : partnerId,
      status: finished ? 'completed' : 'active',
      winnerUserId: winnerId,
      silentPush: isPair && !finished,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-terracotta">You: {scores[userId] ?? 0} pairs</span>
        <span className="text-muted">
          {lastReveal ? 'Last peek shown briefly!' : 'Match a pair to go again'}
        </span>
        <span className="text-sage">{partnerName}: {scores[partnerId] ?? 0} pairs</span>
      </div>

      <div className="mx-auto grid max-w-xs grid-cols-4 gap-2">
        {deck.map((emoji, idx) => {
          const isMatched = matched[idx]
          const isFirst = firstPick === idx
          const isPeek = Boolean(lastReveal && (lastReveal[0] === idx || lastReveal[1] === idx))
          const faceUp = isMatched || isFirst || isPeek

          return (
            <button
              aria-label={`Card ${idx + 1}`}
              className={`grid aspect-square place-items-center rounded-2xl text-2xl font-bold transition ${
                isMatched
                  ? 'bg-sage/20 ring-1 ring-sage/40'
                  : isFirst
                    ? 'bg-accent/20 ring-2 ring-accent'
                    : isPeek
                      ? 'bg-amber-500/15 ring-1 ring-amber-400'
                      : 'bg-black/[0.06] hover:bg-accent/15 dark:bg-white/10'
              }`}
              disabled={!myTurn || busy || isMatched || isFirst || session.status !== 'active'}
              key={idx}
              onClick={() => void flipCard(idx)}
              type="button"
            >
              {faceUp ? emoji : '♡'}
            </button>
          )
        })}
      </div>
    </Card>
  )
}

// ============================================================================
// 15. TRIVIA DUEL (5-Round Async Trivia)
// ============================================================================
export function TriviaDuelGame({ session, userId, partnerId, partnerName, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const questions = (Array.isArray(st.questions) ? st.questions : []) as TriviaQuestionItem[]
  const answers = ((st.answers ?? {}) as Record<string, number[]>)
  const myAnswers = answers[userId] ?? []
  const partnerAnswers = answers[partnerId] ?? []

  const currentIdx = myAnswers.length
  const currentQ = questions[currentIdx]

  async function pickAnswer(optIdx: number) {
    if (!currentQ || busy || session.status !== 'active') return
    const nextMine = [...myAnswers, optIdx]
    const nextAnswers = { ...answers, [userId]: nextMine }
    const bothDone = nextMine.length >= questions.length && partnerAnswers.length >= questions.length

    let winnerId: string | null = null
    if (bothDone) {
      const myHits = questions.filter((q, i) => nextMine[i] === q.correctIndex).length
      const theirHits = questions.filter((q, i) => partnerAnswers[i] === q.correctIndex).length
      if (myHits > theirHits) winnerId = userId
      else if (theirHits > myHits) winnerId = partnerId
    }

    await commitMove({
      nextState: { ...st, answers: nextAnswers } as Record<string, Json>,
      nextTurnUserId: null,
      status: bothDone ? 'completed' : 'active',
      winnerUserId: winnerId,
      silentPush: nextMine.length < questions.length,
      pushBody: bothDone
        ? 'Both Trivia Duel scorecards are in — see how you matched!'
        : `Finished all 5 Trivia Duel questions — your turn to answer ♡`,
    })
  }

  const myCorrectCount = questions.filter((q, i) => myAnswers[i] === q.correctIndex).length
  const partnerCorrectCount = questions.filter((q, i) => partnerAnswers[i] === q.correctIndex).length

  return (
    <Card className="space-y-4">
      {currentQ && session.status === 'active' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="rounded-full bg-accent/15 px-3 py-1 font-semibold text-accent">
              {currentQ.category}
            </span>
            <span className="text-muted">
              Question {currentIdx + 1} / {questions.length}
            </span>
          </div>
          <h3 className="font-display text-lg font-semibold leading-snug text-ink dark:text-warm-100">
            {currentQ.question}
          </h3>
          <div className="grid gap-2">
            {currentQ.options.map((opt, idx) => (
              <button
                className="rounded-2xl bg-black/[0.04] px-4 py-3 text-left text-sm font-medium text-ink transition hover:bg-accent hover:text-white dark:bg-white/10 dark:text-warm-100"
                disabled={busy}
                key={opt}
                onClick={() => void pickAnswer(idx)}
                type="button"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl bg-black/[0.03] px-4 py-3 text-sm font-semibold dark:bg-white/5">
            <span className="text-terracotta">You: {myCorrectCount} / {questions.length}</span>
            <span className="text-sage">
              {partnerName}:{' '}
              {partnerAnswers.length >= questions.length
                ? `${partnerCorrectCount} / ${questions.length}`
                : `${partnerAnswers.length}/${questions.length} answered…`}
            </span>
          </div>

          <div className="space-y-2">
            {questions.map((q, idx) => {
              const bothAnsweredThis = myAnswers.length > idx && partnerAnswers.length > idx
              return (
                <div className="rounded-2xl bg-black/[0.025] p-3 text-xs dark:bg-white/[0.04]" key={q.id}>
                  <p className="font-semibold text-ink dark:text-warm-100">{q.question}</p>
                  <p className="mt-1 text-sage">Answer: {q.options[q.correctIndex]}</p>
                  <p className="mt-0.5 text-muted">
                    You picked: {q.options[myAnswers[idx]] ?? '—'}
                    {bothAnsweredThis ? ` • ${partnerName}: ${q.options[partnerAnswers[idx]]}` : ''}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </Card>
  )
}
