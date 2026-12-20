import { Link, useParams } from 'react-router-dom'
import { Card } from '../../../components/ui/Card'
import { useAuth } from '../../../hooks/useAuth'
import { useCouple } from '../../../hooks/useCouple'
import type { LittleGameId } from '../../../types'
import { useGameSession, useGamesRealtime } from '../useGames'
import {
  BattleshipGame,
  CheckersGame,
  ConnectFourGame,
  DotsAndBoxesGame,
  MancalaGame,
  ReversiGame,
  TicTacToeGame,
  UltimateTicTacToeGame,
  type GameRendererProps,
} from './BoardStrategyGames'
import {
  DrawAndGuessGame,
  EmojiCharadesGame,
  PassTheDrawingGame,
  RockPaperScissorsGame,
  StoryBuilderGame,
  ThisOrThatGame,
  WouldYouRatherGame,
} from './CreativeCoupleGames'
import { GameShell } from './GameShell'
import { LITTLE_GAME_MAP } from './registry'
import {
  AnagramsGame,
  HangmanGame,
  MemoryMatchGame,
  TriviaDuelGame,
  TwentyQuestionsGame,
  WordChainGame,
  WordDuelGame,
} from './WordBrainGames'

function renderGameByType(gameType: LittleGameId, props: GameRendererProps) {
  switch (gameType) {
    case 'tic-tac-toe':
      return <TicTacToeGame {...props} />
    case 'ultimate-ttt':
      return <UltimateTicTacToeGame {...props} />
    case 'connect-four':
      return <ConnectFourGame {...props} />
    case 'dots-and-boxes':
      return <DotsAndBoxesGame {...props} />
    case 'reversi':
      return <ReversiGame {...props} />
    case 'battleship':
      return <BattleshipGame {...props} />
    case 'checkers':
      return <CheckersGame {...props} />
    case 'mancala':
      return <MancalaGame {...props} />
    case 'word-duel':
      return <WordDuelGame {...props} />
    case 'hangman':
      return <HangmanGame {...props} />
    case 'word-chain':
      return <WordChainGame {...props} />
    case 'twenty-questions':
      return <TwentyQuestionsGame {...props} />
    case 'anagrams':
      return <AnagramsGame {...props} />
    case 'memory-match':
      return <MemoryMatchGame {...props} />
    case 'trivia-duel':
      return <TriviaDuelGame {...props} />
    case 'draw-and-guess':
      return <DrawAndGuessGame {...props} />
    case 'pass-the-drawing':
      return <PassTheDrawingGame {...props} />
    case 'story-builder':
      return <StoryBuilderGame {...props} />
    case 'this-or-that':
      return <ThisOrThatGame {...props} />
    case 'would-you-rather':
      return <WouldYouRatherGame {...props} />
    case 'emoji-charades':
      return <EmojiCharadesGame {...props} />
    case 'rock-paper-scissors':
      return <RockPaperScissorsGame {...props} />
  }
}

export function ActiveGamePage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const { user, profile } = useAuth()
  const coupleQuery = useCouple()

  const couple = coupleQuery.data?.couple
  const partner = coupleQuery.data?.partner
  const sessionQuery = useGameSession(sessionId, couple?.id)

  useGamesRealtime(couple?.id, { sessionId })

  if (sessionQuery.isLoading || !user || !partner) {
    return (
      <Card className="py-10 text-center text-sm text-muted">
        Setting up your game table…
      </Card>
    )
  }

  const session = sessionQuery.data
  const meta = session ? LITTLE_GAME_MAP.get(session.game_type as LittleGameId) : undefined

  if (!session || !meta) {
    return (
      <Card className="space-y-3 py-8 text-center">
        <p className="font-display text-lg font-semibold text-ink dark:text-warm-100">
          Game board not found
        </p>
        <Link className="text-xs font-semibold text-accent underline" to="/app/games/little-games">
          Return to Little Games lobby
        </Link>
      </Card>
    )
  }

  const myName = profile?.display_name.split(' ')[0] || 'You'
  const partnerName = partner.display_name.split(' ')[0] || 'Partner'

  return (
    <GameShell
      meta={meta}
      myName={myName}
      partnerId={partner.id}
      partnerName={partnerName}
      session={session}
      userId={user.id}
    >
      {({ myTurn, busy, commitMove }) =>
        renderGameByType(meta.id, {
          session,
          userId: user.id,
          partnerId: partner.id,
          myName,
          partnerName,
          myTurn,
          busy,
          commitMove,
        })
      }
    </GameShell>
  )
}
