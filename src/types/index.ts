export interface PublicProfile {
  id: string
  username: string | null
  display_name: string
  avatar_url: string | null
}

// --- Games Suite Shared Domain Types ---

export type LittleGameCategory = 'board' | 'word' | 'creative'

export type LittleGameId =
  // Classic Board & Strategy (8)
  | 'tic-tac-toe'
  | 'ultimate-ttt'
  | 'connect-four'
  | 'dots-and-boxes'
  | 'reversi'
  | 'battleship'
  | 'checkers'
  | 'mancala'
  // Word & Brain Games (7)
  | 'word-duel'
  | 'hangman'
  | 'word-chain'
  | 'twenty-questions'
  | 'anagrams'
  | 'memory-match'
  | 'trivia-duel'
  // Creative & Couple-Focused (7)
  | 'draw-and-guess'
  | 'pass-the-drawing'
  | 'story-builder'
  | 'this-or-that'
  | 'would-you-rather'
  | 'emoji-charades'
  | 'rock-paper-scissors'

export type KnowMeVibe =
  | 'Deep & Thoughtful'
  | 'Silly & Random'
  | 'Memories'
  | 'Future Dreams'
  | 'Daily Quirks'
  | 'Spicy & Romantic'

export interface KnowMeQuestion {
  id: string
  text: string
  category: KnowMeVibe
}

export interface KnowMeReactionEntry {
  emoji?: string
  comment?: string
  updatedAt?: string
}

export type WatchMediaType = 'Movie' | 'Series' | 'Anime' | 'Doc' | 'Stand-up'

export type WatchMood =
  | 'Cozy'
  | 'Mind-bending'
  | 'Laugh'
  | 'Cry'
  | 'Thrilling'
  | 'Background'

export interface WatchCatalogItem {
  id: string
  title: string
  year: number
  type: WatchMediaType
  genres: string[]
  mood: WatchMood[]
  runtimeMin: number
  rating: string
  synopsis: string
  streamingTags: string[]
}

export type RouletteCategory =
  | 'Cozy at Home'
  | 'Long-Distance / Virtual'
  | 'Food & Cooking'
  | 'Outdoor & Adventure'
  | 'Creative & DIY'
  | 'Deep Talks & Connection'
  | 'Spontaneous & Silly'

export type RouletteDuration = 'quick' | 'medium' | 'long'
export type RouletteCost = 'free' | 'low' | 'splurge'

export interface RouletteActivity {
  id: string
  text: string
  category: RouletteCategory
  duration: RouletteDuration
  cost: RouletteCost
  remoteFriendly: boolean
  isCustom?: boolean
}
