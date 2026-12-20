import type { GameSession, Json } from '../../../lib/database.types'
import type { LittleGameCategory, LittleGameId } from '../../../types'
import {
  ANAGRAM_BANK,
  DRAW_PROMPTS,
  STORY_TWISTS,
  THIS_OR_THAT_DECK,
  TRIVIA_BANK,
  WOULD_YOU_RATHER_DECK,
} from './wordBanks'

export interface LittleGameMeta {
  id: LittleGameId
  title: string
  category: LittleGameCategory
  emoji: string
  tagline: string
  rules: string
  createInitialState: (starterId: string, partnerId: string) => {
    state: Record<string, Json>
    firstTurnUserId: string | null
  }
}

function pickRandom<T>(items: T[], count: number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy.slice(0, count)
}

function scrambleWord(word: string): string {
  const chars = word.split('')
  for (let attempt = 0; attempt < 12; attempt += 1) {
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = chars[i]
      chars[i] = chars[j]
      chars[j] = tmp
    }
    const candidate = chars.join('')
    if (candidate !== word) return candidate
  }
  return word.split('').reverse().join('')
}

function createCheckersBoard(): number[][] {
  // 0 = empty, 1 = p1 piece, 2 = p2 piece, 3 = p1 king, 4 = p2 king
  // p2 starts at rows 0..2, p1 starts at rows 5..7
  const board: number[][] = Array.from({ length: 8 }, () => Array(8).fill(0) as number[])
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if ((r + c) % 2 === 1) {
        if (r < 3) board[r][c] = 2
        else if (r > 4) board[r][c] = 1
      }
    }
  }
  return board
}

function createReversiBoard(): number[][] {
  // 0 = empty, 1 = p1 (starter), 2 = p2 (partner)
  const board: number[][] = Array.from({ length: 8 }, () => Array(8).fill(0) as number[])
  board[3][3] = 2
  board[3][4] = 1
  board[4][3] = 1
  board[4][4] = 2
  return board
}

export const LITTLE_GAMES: LittleGameMeta[] = [
  // --- CLASSIC BOARD & STRATEGY (8) ---
  {
    id: 'tic-tac-toe',
    title: 'Tic-Tac-Toe',
    category: 'board',
    emoji: '✕',
    tagline: 'Classic 3×3 hearts & crosses.',
    rules: 'Take turns claiming cells on a 3×3 grid. First to line up three in a row horizontally, vertically, or diagonally wins!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        board: Array(9).fill(null),
        winLine: null,
        isDraw: false,
      },
    }),
  },
  {
    id: 'ultimate-ttt',
    title: 'Ultimate Tic-Tac-Toe',
    category: 'board',
    emoji: '⊞',
    tagline: 'Nine mini-boards where every move steers the next.',
    rules: 'Where you play inside a mini 3×3 board sends your partner to that matching mini-board! Win three mini-boards in a row to take the crown. If sent to a finished mini-board, play anywhere open.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        boards: Array.from({ length: 9 }, () => Array(9).fill(null)),
        macro: Array(9).fill(null),
        activeBoard: null,
        isDraw: false,
      },
    }),
  },
  {
    id: 'connect-four',
    title: 'Connect Four',
    category: 'board',
    emoji: '🔴',
    tagline: 'Drop tokens into a 7×6 rack to link four.',
    rules: 'Tap any column to drop your disc to the lowest open slot. Connect four discs horizontally, vertically, or diagonally.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        grid: Array.from({ length: 6 }, () => Array(7).fill(0)),
        lastMove: null,
        winCells: null,
        isDraw: false,
      },
    }),
  },
  {
    id: 'dots-and-boxes',
    title: 'Dots and Boxes',
    category: 'board',
    emoji: '⬚',
    tagline: 'Draw lines on a 6×6 dot grid—closing a box earns another turn.',
    rules: 'Tap any unclicked line between two adjacent dots. Completing the fourth wall of a 1×1 box claims it for you and immediately gives you an extra turn! Most boxes out of 25 wins.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        // 6 rows of 5 horizontal edges; 5 rows of 6 vertical edges; 5x5 boxes
        hEdges: Array.from({ length: 6 }, () => Array(5).fill(0)),
        vEdges: Array.from({ length: 5 }, () => Array(6).fill(0)),
        boxes: Array.from({ length: 5 }, () => Array(5).fill(0)),
      },
    }),
  },
  {
    id: 'reversi',
    title: 'Reversi / Othello',
    category: 'board',
    emoji: '⚫',
    tagline: 'Outflank discs across an 8×8 board to flip them yours.',
    rules: 'Place a disc so it sandwiches one or more of your partner’s discs in any straight line—every sandwiched disc flips to your color! If a player has no legal move, the turn passes automatically.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        board: createReversiBoard(),
        lastMove: null,
      },
    }),
  },
  {
    id: 'battleship',
    title: 'Battleship',
    category: 'board',
    emoji: '🚢',
    tagline: 'Hide your 4-ship fleet on an 8×8 sea and trade radar strikes.',
    rules: 'First, both partners place and lock in their four ships (lengths 4, 3, 3, and 2). Once both fleets are hidden, take turns firing coordinates until one fleet is completely sunk!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: null, // Both place simultaneously first
      state: {
        p1: starterId,
        p2: partnerId,
        phase: 'setup',
        fleets: {},
        ready: {},
        shots: {
          [starterId]: [],
          [partnerId]: [],
        },
        lastNote: 'Arrange your fleets to begin!',
      },
    }),
  },
  {
    id: 'checkers',
    title: 'Checkers',
    category: 'board',
    emoji: '♛',
    tagline: 'Diagonal jumps, multi-jump chains, and King promotions.',
    rules: 'Tap one of your pieces, then tap a highlighted diagonal destination. Jump over opponent pieces to capture them—chain multi-jumps when available! Reach the far row to crown a King that moves backward and forward.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        board: createCheckersBoard(),
        mustContinueFrom: null,
      },
    }),
  },
  {
    id: 'mancala',
    title: 'Mancala',
    category: 'board',
    emoji: '🥣',
    tagline: 'Sow pebbles around 6 pits with captures and bonus turns.',
    rules: 'Pick one of the 6 pits on your side to sow its pebbles counter-clockwise one by one (including your store, skipping your partner’s store). Land your last pebble in your store for a free turn! Land in an empty pit on your side to capture your partner’s opposite pit.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        // Indices 0..5 = p1 pits, 6 = p1 store, 7..12 = p2 pits, 13 = p2 store
        pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0],
        lastNote: 'Tap any pit on your row to sow pebbles.',
      },
    }),
  },

  // --- WORD & BRAIN GAMES (7) ---
  {
    id: 'word-duel',
    title: 'Word Duel',
    category: 'word',
    emoji: '🟩',
    tagline: 'Pick a secret 5-letter word for your partner to crack in 6 tries.',
    rules: 'One partner sets a secret 5-letter word (or taps Random). The other gets 6 Wordle-style guesses: Sage = right spot, Amber = wrong spot, Muted = not in word!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        setterId: starterId,
        guesserId: partnerId,
        phase: 'setting',
        secretWord: '',
        guesses: [],
      },
    }),
  },
  {
    id: 'hangman',
    title: 'Hangman (Petal Edition)',
    category: 'word',
    emoji: '🌸',
    tagline: 'Custom secret phrase, gentle hint, and an 8-petal flower.',
    rules: 'Set a secret word or short phrase plus a cozy hint. Your partner guesses letters before all 8 flower petals drift away!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        setterId: starterId,
        guesserId: partnerId,
        phase: 'setting',
        phrase: '',
        hint: '',
        guessedLetters: [],
        wrongCount: 0,
      },
    }),
  },
  {
    id: 'word-chain',
    title: 'Word Chain',
    category: 'word',
    emoji: '🔗',
    tagline: 'Every new word starts with the last letter of the one before.',
    rules: 'Take turns adding a real English word (at least 3 letters). It must begin with the last letter of the previous word, and no repeats allowed! Build the longest chain you can.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        words: [],
        authors: [],
      },
    }),
  },
  {
    id: 'twenty-questions',
    title: '20 Questions',
    category: 'word',
    emoji: '🔮',
    tagline: 'Lock in a secret thing while your partner narrows it down async.',
    rules: 'The Thinker chooses a secret subject and category. The Guesser asks up to 20 Yes/No questions (or takes a bold final guess anytime), and the Thinker replies Yes, No, Sometimes, or So Close!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        thinkerId: starterId,
        guesserId: partnerId,
        phase: 'setup',
        secret: '',
        category: 'Thing / Object',
        qa: [],
        pendingQuestion: null,
      },
    }),
  },
  {
    id: 'anagrams',
    title: 'Anagrams Scramble',
    category: 'word',
    emoji: '🔤',
    tagline: 'Unscramble 5 cozy words—or set custom scrambles for each other.',
    rules: 'Unscramble the shuffled letters using the clue! Take turns cracking 5 rounds together (or write a custom word for the next round) to build your shared streak.',
    createInitialState: (starterId, partnerId) => {
      const picks = pickRandom(ANAGRAM_BANK, 5).map((item) => ({
        word: item.word,
        clue: item.clue,
        scrambled: scrambleWord(item.word),
      }))
      return {
        firstTurnUserId: starterId,
        state: {
          p1: starterId,
          p2: partnerId,
          round: 0,
          rounds: picks,
          solvedBy: [],
        },
      }
    },
  },
  {
    id: 'memory-match',
    title: 'Memory Match',
    category: 'word',
    emoji: '🃏',
    tagline: 'Flip pairs across a shared 16-card cozy deck.',
    rules: 'Flip two cards on your turn. Find a matching pair to score it and go again! If they don’t match, both partners get to see what was underneath before the turn passes.',
    createInitialState: (starterId, partnerId) => {
      const icons = ['☕', '🌙', '🍓', '💌', '🦊', '🌻', '🕯️', '🎈']
      const deck = pickRandom([...icons, ...icons], 16)
      return {
        firstTurnUserId: starterId,
        state: {
          p1: starterId,
          p2: partnerId,
          deck,
          matched: Array(16).fill(false),
          firstPick: null,
          lastReveal: null,
          scores: {
            [starterId]: 0,
            [partnerId]: 0,
          },
        },
      }
    },
  },
  {
    id: 'trivia-duel',
    title: 'Trivia Duel',
    category: 'word',
    emoji: '🧠',
    tagline: 'Five async trivia rounds across nature, food, films & travel.',
    rules: 'Both partners answer the same 5 multiple-choice questions at their own pace. Answers reveal round by round once you both lock in!',
    createInitialState: (starterId, partnerId) => {
      const questions = pickRandom(TRIVIA_BANK, 5)
      return {
        firstTurnUserId: null,
        state: {
          p1: starterId,
          p2: partnerId,
          questions: questions as unknown as Json,
          answers: {
            [starterId]: [],
            [partnerId]: [],
          },
        },
      }
    },
  },

  // --- CREATIVE & COUPLE-FOCUSED (7) ---
  {
    id: 'draw-and-guess',
    title: 'Draw & Guess',
    category: 'creative',
    emoji: '🎨',
    tagline: 'Sketch a prompt on canvas for your partner to decode.',
    rules: 'Pick one of three playful prompts (or invent your own), sketch it on the touch canvas, and send! Your partner guesses until they nail it.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        drawerId: starterId,
        guesserId: partnerId,
        phase: 'drawing',
        promptOptions: pickRandom(DRAW_PROMPTS, 3),
        secretPrompt: '',
        imageDataUrl: '',
        guesses: [],
      },
    }),
  },
  {
    id: 'pass-the-drawing',
    title: 'Pass the Drawing',
    category: 'creative',
    emoji: '👾',
    tagline: 'Draw Head → Torso → Legs blindly, then unveil the masterpiece.',
    rules: 'Exquisite Corpse! Partner 1 draws the Head extending lines to the bottom seam. Partner 2 sees ONLY that thin bottom edge to connect the Torso. Partner 1 finishes the Legs—then all three stitch together!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        step: 0, // 0 = head (p1), 1 = torso (p2), 2 = legs (p1), 3 = revealed
        panels: ['', '', ''],
        creatureName: '',
      },
    }),
  },
  {
    id: 'story-builder',
    title: 'Story Builder',
    category: 'creative',
    emoji: '📖',
    tagline: 'Take turns adding 1–2 sentences to an 8-part keepsake tale.',
    rules: 'Alternate writing a sentence or two! Each turn offers an optional playful plot twist prompt. After 8 turns (or whenever you tap Finish Story), read your completed tale together.',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        p1: starterId,
        p2: partnerId,
        title: 'Once Upon a Little Moment',
        entries: [],
        twists: STORY_TWISTS,
      },
    }),
  },
  {
    id: 'this-or-that',
    title: 'This or That',
    category: 'creative',
    emoji: '⚖️',
    tagline: 'Seven cozy preference pairs—see where your instincts twin.',
    rules: 'Both partners tap through 7 preference pairs independently. Once both finish, reveal where you matched and where opposites attract!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: null,
      state: {
        p1: starterId,
        p2: partnerId,
        cards: pickRandom(THIS_OR_THAT_DECK, 7) as unknown as Json,
        picks: {
          [starterId]: {},
          [partnerId]: {},
        },
      },
    }),
  },
  {
    id: 'would-you-rather',
    title: 'Would You Rather',
    category: 'creative',
    emoji: '💭',
    tagline: 'Pick your answer AND guess which side your partner will choose.',
    rules: 'Across 5 playful dilemmas, choose your own preference and predict what your partner picked. Reveals side-by-side when both finish!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: null,
      state: {
        p1: starterId,
        p2: partnerId,
        cards: pickRandom(WOULD_YOU_RATHER_DECK, 5) as unknown as Json,
        responses: {
          [starterId]: {},
          [partnerId]: {},
        },
      },
    }),
  },
  {
    id: 'emoji-charades',
    title: 'Emoji Charades',
    category: 'creative',
    emoji: '🎭',
    tagline: 'Encode a movie, song, or memory purely in emojis.',
    rules: 'Build an emoji sequence clue for a Movie, Song, Book, or Shared Memory. Your partner decodes the title (and can tap for a gentle clue if stumped)!',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: starterId,
      state: {
        senderId: starterId,
        guesserId: partnerId,
        phase: 'composing',
        topic: 'Movie',
        emojis: '',
        answer: '',
        hint: '',
        hintRevealed: false,
        guesses: [],
      },
    }),
  },
  {
    id: 'rock-paper-scissors',
    title: 'Rock Paper Scissors',
    category: 'creative',
    emoji: '✌️',
    tagline: 'Best-of-5 blind commit-and-reveal clashes.',
    rules: 'Lock in Rock, Paper, or Scissors privately each round—choices stay hidden until both commit! First to 3 round wins takes the match (draws replay cleanly).',
    createInitialState: (starterId, partnerId) => ({
      firstTurnUserId: null,
      state: {
        p1: starterId,
        p2: partnerId,
        commits: {},
        rounds: [],
        scores: {
          [starterId]: 0,
          [partnerId]: 0,
        },
      },
    }),
  },
]

export const LITTLE_GAME_MAP: Map<LittleGameId, LittleGameMeta> = new Map(
  LITTLE_GAMES.map((g) => [g.id, g]),
)

export function isMyActionNeeded(session: GameSession, userId: string): boolean {
  if (session.status !== 'active') return false
  if (session.current_turn_user_id) {
    return session.current_turn_user_id === userId
  }

  // Simultaneous / blind-commit games check per-user readiness in state_json
  const st = (session.state_json ?? {}) as Record<string, unknown>

  switch (session.game_type as LittleGameId) {
    case 'battleship': {
      if (st.phase === 'setup') {
        const ready = (st.ready ?? {}) as Record<string, boolean>
        return !ready[userId]
      }
      return false
    }
    case 'trivia-duel': {
      const questions = Array.isArray(st.questions) ? st.questions : []
      const answers = ((st.answers ?? {}) as Record<string, unknown[]>)[userId] ?? []
      return answers.length < questions.length
    }
    case 'this-or-that': {
      const cards = Array.isArray(st.cards) ? st.cards : []
      const picks = ((st.picks ?? {}) as Record<string, Record<string, string>>)[userId] ?? {}
      return Object.keys(picks).length < cards.length
    }
    case 'would-you-rather': {
      const cards = Array.isArray(st.cards) ? st.cards : []
      const responses = ((st.responses ?? {}) as Record<string, Record<string, unknown>>)[userId] ?? {}
      return Object.keys(responses).length < cards.length
    }
    case 'rock-paper-scissors': {
      const commits = (st.commits ?? {}) as Record<string, string>
      return !commits[userId]
    }
    default:
      return false
  }
}
