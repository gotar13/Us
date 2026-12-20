import { useMemo, useState } from 'react'
import { RotateCw, Shuffle, Target } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import type { GameSession, Json } from '../../../lib/database.types'
import type { CommitMoveInput } from './GameShell'

export interface GameRendererProps {
  session: GameSession
  userId: string
  partnerId: string
  myName: string
  partnerName: string
  myTurn: boolean
  busy: boolean
  commitMove: (input: CommitMoveInput) => Promise<void>
}

const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]

function checkTttWinner(board: Array<string | null>): { winner: string | null; line: number[] | null } {
  for (const line of TTT_LINES) {
    const [a, b, c] = line
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line }
    }
  }
  return { winner: null, line: null }
}

// ============================================================================
// 1. TIC-TAC-TOE (3x3)
// ============================================================================
export function TicTacToeGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const board = (Array.isArray(st.board) ? st.board : Array(9).fill(null)) as Array<string | null>
  const winLine = (Array.isArray(st.winLine) ? st.winLine : null) as number[] | null

  async function handleCell(idx: number) {
    if (!myTurn || busy || session.status !== 'active' || board[idx]) return
    const next = [...board]
    next[idx] = userId
    const { winner, line } = checkTttWinner(next)
    const isDraw = !winner && next.every(Boolean)

    await commitMove({
      nextState: { ...st, board: next, winLine: line, isDraw } as Record<string, Json>,
      nextTurnUserId: winner || isDraw ? null : partnerId,
      status: winner || isDraw ? 'completed' : 'active',
      winnerUserId: winner,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>You: <strong className="text-accent">{userId === p1 ? '✕' : '♡'}</strong></span>
        <span>{partnerName}: <strong className="text-sage">{userId === p1 ? '♡' : '✕'}</strong></span>
      </div>
      <div className="mx-auto grid max-w-xs grid-cols-3 gap-2.5">
        {board.map((cell, idx) => {
          const isWin = winLine?.includes(idx)
          const mark = cell ? (cell === p1 ? '✕' : '♡') : ''
          return (
            <button
              aria-label={`Cell ${idx + 1}`}
              className={`grid aspect-square place-items-center rounded-2xl text-3xl font-bold transition ${
                isWin
                  ? 'bg-accent text-white shadow-md'
                  : cell
                    ? 'bg-black/[0.04] dark:bg-white/10 ' + (cell === p1 ? 'text-terracotta' : 'text-sage')
                    : 'bg-app hover:bg-accent/10 dark:bg-white/5'
              }`}
              disabled={!myTurn || busy || Boolean(cell) || session.status !== 'active'}
              key={idx}
              onClick={() => void handleCell(idx)}
              type="button"
            >
              {mark}
            </button>
          )
        })}
      </div>
    </Card>
  )
}

// ============================================================================
// 2. ULTIMATE TIC-TAC-TOE (9x9)
// ============================================================================
export function UltimateTicTacToeGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const boards = (Array.isArray(st.boards)
    ? st.boards
    : Array.from({ length: 9 }, () => Array(9).fill(null))) as Array<Array<string | null>>
  const macro = (Array.isArray(st.macro) ? st.macro : Array(9).fill(null)) as Array<string | null>
  const activeBoard = typeof st.activeBoard === 'number' ? st.activeBoard : null

  function canPlayMini(bIdx: number): boolean {
    if (macro[bIdx]) return false
    if (boards[bIdx].every(Boolean)) return false
    if (activeBoard === null) return true
    return activeBoard === bIdx
  }

  async function handlePlay(bIdx: number, cIdx: number) {
    if (!myTurn || busy || session.status !== 'active') return
    if (!canPlayMini(bIdx) || boards[bIdx][cIdx]) return

    const nextBoards = boards.map((b, i) => (i === bIdx ? [...b] : b))
    nextBoards[bIdx][cIdx] = userId

    const nextMacro = [...macro]
    const miniResult = checkTttWinner(nextBoards[bIdx])
    if (miniResult.winner) {
      nextMacro[bIdx] = miniResult.winner
    } else if (nextBoards[bIdx].every(Boolean)) {
      nextMacro[bIdx] = 'draw'
    }

    const cleanMacroForWin = nextMacro.map((m) => (m === 'draw' ? null : m))
    const macroResult = checkTttWinner(cleanMacroForWin)
    const allClosed = nextMacro.every((m, idx) => Boolean(m) || nextBoards[idx].every(Boolean))

    let winner: string | null = macroResult.winner
    if (!winner && allClosed) {
      const p1Count = nextMacro.filter((m) => m === p1).length
      const p2Count = nextMacro.filter((m) => m && m !== 'draw' && m !== p1).length
      if (p1Count > p2Count) winner = p1
      else if (p2Count > p1Count) winner = userId === p1 ? partnerId : p1
    }

    const targetOpen = !nextMacro[cIdx] && !nextBoards[cIdx].every(Boolean)
    const nextActive = targetOpen ? cIdx : null

    await commitMove({
      nextState: {
        ...st,
        boards: nextBoards,
        macro: nextMacro,
        activeBoard: winner || allClosed ? null : nextActive,
        isDraw: !winner && allClosed,
      } as Record<string, Json>,
      nextTurnUserId: winner || allClosed ? null : partnerId,
      status: winner || allClosed ? 'completed' : 'active',
      winnerUserId: winner,
    })
  }

  return (
    <Card className="space-y-3 p-3.5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>You: <strong className="text-terracotta">{userId === p1 ? '✕' : '♡'}</strong></span>
        <span>
          {activeBoard !== null
            ? `Target quadrant #${activeBoard + 1}`
            : 'Any open quadrant is playable'}
        </span>
        <span>{partnerName}: <strong className="text-sage">{userId === p1 ? '♡' : '✕'}</strong></span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
        {boards.map((mini, bIdx) => {
          const playable = session.status === 'active' && canPlayMini(bIdx)
          const claimed = macro[bIdx]
          return (
            <div
              className={`relative rounded-2xl p-1.5 ring-1 transition ${
                playable && myTurn
                  ? 'bg-accent/[0.08] ring-2 ring-accent'
                  : 'bg-black/[0.03] ring-black/5 dark:bg-white/[0.04] dark:ring-white/10'
              }`}
              key={bIdx}
            >
              <div className="grid grid-cols-3 gap-1">
                {mini.map((cell, cIdx) => {
                  const mark = cell ? (cell === p1 ? '✕' : '♡') : ''
                  return (
                    <button
                      aria-label={`Board ${bIdx + 1} cell ${cIdx + 1}`}
                      className={`grid aspect-square place-items-center rounded-lg text-xs font-bold sm:text-sm ${
                        cell
                          ? cell === p1
                            ? 'bg-terracotta/15 text-terracotta'
                            : 'bg-sage/20 text-sage'
                          : 'bg-card/80 hover:bg-accent/15 dark:bg-white/5'
                      }`}
                      disabled={!myTurn || busy || !playable || Boolean(cell)}
                      key={cIdx}
                      onClick={() => void handlePlay(bIdx, cIdx)}
                      type="button"
                    >
                      {mark}
                    </button>
                  )
                })}
              </div>

              {claimed && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-2xl bg-card/85 text-3xl font-bold backdrop-blur-[1px] dark:bg-plum/85">
                  <span className={claimed === p1 ? 'text-terracotta' : claimed === 'draw' ? 'text-muted text-lg' : 'text-sage'}>
                    {claimed === 'draw' ? '—' : claimed === p1 ? '✕' : '♡'}
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ============================================================================
// 3. CONNECT FOUR (7x6)
// ============================================================================
export function ConnectFourGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const myNum = userId === p1 ? 1 : 2
  const grid = (Array.isArray(st.grid)
    ? st.grid
    : Array.from({ length: 6 }, () => Array(7).fill(0))) as number[][]
  const winCells = (Array.isArray(st.winCells) ? st.winCells : null) as number[][] | null

  function findFour(g: number[][]): { winnerNum: number; cells: number[][] } | null {
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]]
    for (let r = 0; r < 6; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const val = g[r][c]
        if (!val) continue
        for (const [dr, dc] of dirs) {
          const cells = [[r, c]]
          for (let step = 1; step < 4; step += 1) {
            const nr = r + dr * step
            const nc = c + dc * step
            if (nr >= 0 && nr < 6 && nc >= 0 && nc < 7 && g[nr][nc] === val) {
              cells.push([nr, nc])
            } else break
          }
          if (cells.length === 4) return { winnerNum: val, cells }
        }
      }
    }
    return null
  }

  async function dropColumn(col: number) {
    if (!myTurn || busy || session.status !== 'active') return
    let targetRow = -1
    for (let r = 5; r >= 0; r -= 1) {
      if (grid[r][col] === 0) {
        targetRow = r
        break
      }
    }
    if (targetRow === -1) return

    const next = grid.map((row) => [...row])
    next[targetRow][col] = myNum

    const found = findFour(next)
    const isFull = !found && next[0].every((v) => v !== 0)
    const winnerId = found ? (found.winnerNum === 1 ? p1 : userId === p1 ? partnerId : userId) : null

    await commitMove({
      nextState: {
        ...st,
        grid: next,
        lastMove: [targetRow, col],
        winCells: found ? found.cells : null,
        isDraw: isFull,
      } as Record<string, Json>,
      nextTurnUserId: found || isFull ? null : partnerId,
      status: found || isFull ? 'completed' : 'active',
      winnerUserId: winnerId,
    })
  }

  const isWinCell = (r: number, c: number) =>
    Boolean(winCells?.some(([wr, wc]) => wr === r && wc === c))

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-full ${myNum === 1 ? 'bg-terracotta' : 'bg-sage'}`} /> You
        </span>
        <span>Tap any column to drop</span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-full ${myNum === 1 ? 'bg-sage' : 'bg-terracotta'}`} /> {partnerName}
        </span>
      </div>

      <div className="mx-auto max-w-sm rounded-3xl bg-black/[0.05] p-2.5 dark:bg-white/[0.06]">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <button
                aria-label={`Column ${c + 1}, row ${r + 1}`}
                className={`aspect-square rounded-full transition ${
                  cell === 1
                    ? 'bg-terracotta shadow-inner'
                    : cell === 2
                      ? 'bg-sage shadow-inner'
                      : 'bg-card hover:bg-accent/15 dark:bg-plum'
                } ${isWinCell(r, c) ? 'ring-4 ring-amber-300' : ''}`}
                disabled={!myTurn || busy || grid[0][c] !== 0 || session.status !== 'active'}
                key={`${r}-${c}`}
                onClick={() => void dropColumn(c)}
                type="button"
              />
            )),
          )}
        </div>
      </div>
    </Card>
  )
}

// ============================================================================
// 4. DOTS AND BOXES (6x6 dots = 5x5 boxes)
// ============================================================================
export function DotsAndBoxesGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const myNum = userId === p1 ? 1 : 2
  const partnerNum = myNum === 1 ? 2 : 1

  const hEdges = (Array.isArray(st.hEdges)
    ? st.hEdges
    : Array.from({ length: 6 }, () => Array(5).fill(0))) as number[][]
  const vEdges = (Array.isArray(st.vEdges)
    ? st.vEdges
    : Array.from({ length: 5 }, () => Array(6).fill(0))) as number[][]
  const boxes = (Array.isArray(st.boxes)
    ? st.boxes
    : Array.from({ length: 5 }, () => Array(5).fill(0))) as number[][]

  let myScore = 0
  let partnerScore = 0
  for (const row of boxes) {
    for (const b of row) {
      if (b === myNum) myScore += 1
      else if (b === partnerNum) partnerScore += 1
    }
  }

  async function claimEdge(kind: 'h' | 'v', r: number, c: number) {
    if (!myTurn || busy || session.status !== 'active') return
    if (kind === 'h' && hEdges[r][c] !== 0) return
    if (kind === 'v' && vEdges[r][c] !== 0) return

    const nextH = hEdges.map((row) => [...row])
    const nextV = vEdges.map((row) => [...row])
    const nextBoxes = boxes.map((row) => [...row])

    if (kind === 'h') nextH[r][c] = myNum
    else nextV[r][c] = myNum

    let claimedNow = 0
    for (let br = 0; br < 5; br += 1) {
      for (let bc = 0; bc < 5; bc += 1) {
        if (
          nextBoxes[br][bc] === 0 &&
          nextH[br][bc] !== 0 &&
          nextH[br + 1][bc] !== 0 &&
          nextV[br][bc] !== 0 &&
          nextV[br][bc + 1] !== 0
        ) {
          nextBoxes[br][bc] = myNum
          claimedNow += 1
        }
      }
    }

    const totalClaimed = nextBoxes.flat().filter((b) => b !== 0).length
    const finished = totalClaimed === 25
    let winnerId: string | null = null
    if (finished) {
      const p1Boxes = nextBoxes.flat().filter((b) => b === 1).length
      const p2Boxes = 25 - p1Boxes
      if (p1Boxes > p2Boxes) winnerId = p1
      else if (p2Boxes > p1Boxes) winnerId = userId === p1 ? partnerId : userId
    }

    const nextTurn = finished ? null : claimedNow > 0 ? userId : partnerId

    await commitMove({
      nextState: {
        ...st,
        hEdges: nextH,
        vEdges: nextV,
        boxes: nextBoxes,
      } as Record<string, Json>,
      nextTurnUserId: nextTurn,
      status: finished ? 'completed' : 'active',
      winnerUserId: winnerId,
      silentPush: claimedNow > 0 && !finished,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="rounded-full bg-terracotta/15 px-3 py-1 text-terracotta">
          You: {myScore}
        </span>
        <span className="text-muted">Closing a box gives a bonus turn!</span>
        <span className="rounded-full bg-sage/20 px-3 py-1 text-sage">
          {partnerName}: {partnerScore}
        </span>
      </div>

      <div className="mx-auto max-w-[310px] select-none py-2">
        {[0, 1, 2, 3, 4, 5].map((r) => (
          <div key={r}>
            {/* Dot + Horizontal Edge Row */}
            <div className="flex items-center">
              {[0, 1, 2, 3, 4, 5].map((c) => (
                <div className="flex items-center" key={`h-${r}-${c}`}>
                  <span className="h-3 w-3 shrink-0 rounded-full bg-ink dark:bg-warm-100" />
                  {c < 5 && (
                    <button
                      aria-label={`Horizontal line ${r + 1},${c + 1}`}
                      className={`mx-0.5 h-3.5 w-11 rounded-full transition sm:w-12 ${
                        hEdges[r][c] === myNum
                          ? 'bg-terracotta'
                          : hEdges[r][c] === partnerNum
                            ? 'bg-sage'
                            : 'bg-black/[0.07] hover:bg-accent/35 dark:bg-white/10'
                      }`}
                      disabled={!myTurn || busy || hEdges[r][c] !== 0 || session.status !== 'active'}
                      onClick={() => void claimEdge('h', r, c)}
                      type="button"
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Vertical Edge + Box Interior Row */}
            {r < 5 && (
              <div className="flex items-center">
                {[0, 1, 2, 3, 4, 5].map((c) => (
                  <div className="flex items-center" key={`v-${r}-${c}`}>
                    <button
                      aria-label={`Vertical line ${r + 1},${c + 1}`}
                      className={`my-0.5 h-11 w-3 shrink-0 rounded-full transition sm:h-12 ${
                        vEdges[r][c] === myNum
                          ? 'bg-terracotta'
                          : vEdges[r][c] === partnerNum
                            ? 'bg-sage'
                            : 'bg-black/[0.07] hover:bg-accent/35 dark:bg-white/10'
                      }`}
                      disabled={!myTurn || busy || vEdges[r][c] !== 0 || session.status !== 'active'}
                      onClick={() => void claimEdge('v', r, c)}
                      type="button"
                    />
                    {c < 5 && (
                      <div
                        className={`mx-0.5 grid h-11 w-11 place-items-center rounded-xl text-xs font-bold sm:h-12 sm:w-12 ${
                          boxes[r][c] === myNum
                            ? 'bg-terracotta/20 text-terracotta'
                            : boxes[r][c] === partnerNum
                              ? 'bg-sage/25 text-sage'
                              : ''
                        }`}
                      >
                        {boxes[r][c] === myNum ? '♡' : boxes[r][c] === partnerNum ? '★' : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}

// ============================================================================
// 5. REVERSI / OTHELLO (8x8)
// ============================================================================
const DIRS_8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]

function getReversiFlips(board: number[][], r: number, c: number, player: number): number[][] {
  if (board[r][c] !== 0) return []
  const opp = player === 1 ? 2 : 1
  const flips: number[][] = []

  for (const [dr, dc] of DIRS_8) {
    const line: number[][] = []
    let nr = r + dr
    let nc = c + dc
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === opp) {
      line.push([nr, nc])
      nr += dr
      nc += dc
    }
    if (line.length > 0 && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === player) {
      flips.push(...line)
    }
  }
  return flips
}

function hasAnyReversiMove(board: number[][], player: number): boolean {
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if (getReversiFlips(board, r, c, player).length > 0) return true
    }
  }
  return false
}

export function ReversiGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const myNum = userId === p1 ? 1 : 2
  const partnerNum = myNum === 1 ? 2 : 1
  const board = (Array.isArray(st.board) ? st.board : []) as number[][]

  const { myCount, partnerCount, legalMap } = useMemo(() => {
    let mine = 0
    let theirs = 0
    const legal = new Set<string>()
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        if (board[r]?.[c] === myNum) mine += 1
        else if (board[r]?.[c] === partnerNum) theirs += 1
        if (myTurn && board[r] && getReversiFlips(board, r, c, myNum).length > 0) {
          legal.add(`${r}-${c}`)
        }
      }
    }
    return { myCount: mine, partnerCount: theirs, legalMap: legal }
  }, [board, myNum, partnerNum, myTurn])

  async function playSquare(r: number, c: number) {
    if (!myTurn || busy || session.status !== 'active') return
    const flips = getReversiFlips(board, r, c, myNum)
    if (flips.length === 0) return

    const next = board.map((row) => [...row])
    next[r][c] = myNum
    for (const [fr, fc] of flips) next[fr][fc] = myNum

    const partnerCanMove = hasAnyReversiMove(next, partnerNum)
    const iCanMoveAgain = !partnerCanMove && hasAnyReversiMove(next, myNum)
    const gameOver = !partnerCanMove && !iCanMoveAgain

    let winnerId: string | null = null
    if (gameOver) {
      const p1Score = next.flat().filter((v) => v === 1).length
      const p2Score = next.flat().filter((v) => v === 2).length
      if (p1Score > p2Score) winnerId = p1
      else if (p2Score > p1Score) winnerId = userId === p1 ? partnerId : userId
    }

    await commitMove({
      nextState: { ...st, board: next, lastMove: [r, c] } as Record<string, Json>,
      nextTurnUserId: gameOver ? null : partnerCanMove ? partnerId : userId,
      status: gameOver ? 'completed' : 'active',
      winnerUserId: winnerId,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 text-terracotta">
          <span className={`h-3 w-3 rounded-full ${myNum === 1 ? 'bg-terracotta' : 'bg-sage'}`} />
          You: {myCount}
        </span>
        <span className="text-muted">Small dots = valid moves</span>
        <span className="inline-flex items-center gap-1.5 text-sage">
          <span className={`h-3 w-3 rounded-full ${partnerNum === 1 ? 'bg-terracotta' : 'bg-sage'}`} />
          {partnerName}: {partnerCount}
        </span>
      </div>

      <div className="mx-auto grid max-w-sm grid-cols-8 gap-1 rounded-2xl bg-black/[0.06] p-1.5 dark:bg-white/[0.07]">
        {board.map((row, r) =>
          row.map((cell, c) => {
            const isLegal = legalMap.has(`${r}-${c}`)
            return (
              <button
                aria-label={`Row ${r + 1} Col ${c + 1}`}
                className="grid aspect-square place-items-center rounded-lg bg-card/90 transition hover:bg-accent/10 dark:bg-plum/90"
                disabled={!isLegal || busy}
                key={`${r}-${c}`}
                onClick={() => void playSquare(r, c)}
                type="button"
              >
                {cell === 1 ? (
                  <span className="h-4/5 w-4/5 rounded-full bg-terracotta shadow-sm" />
                ) : cell === 2 ? (
                  <span className="h-4/5 w-4/5 rounded-full bg-sage shadow-sm" />
                ) : isLegal ? (
                  <span className="h-2 w-2 rounded-full bg-accent/60" />
                ) : null}
              </button>
            )
          }),
        )}
      </div>
    </Card>
  )
}

// ============================================================================
// 6. BATTLESHIP (8x8 Hidden Fleet + Radar Strikes)
// ============================================================================
interface ShipPlacement {
  name: string
  size: number
  cells: number[] // 0..63
}

const FLEET_SPECS = [
  { name: 'Cruiser', size: 4 },
  { name: 'Frigate', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Sloop', size: 2 },
]

function generateRandomFleet(): ShipPlacement[] {
  const occupied = new Set<number>()
  const fleet: ShipPlacement[] = []

  for (const spec of FLEET_SPECS) {
    let placed = false
    for (let attempt = 0; attempt < 200 && !placed; attempt += 1) {
      const horiz = Math.random() < 0.5
      const r = Math.floor(Math.random() * (horiz ? 8 : 9 - spec.size))
      const c = Math.floor(Math.random() * (horiz ? 9 - spec.size : 8))
      const cells: number[] = []
      for (let k = 0; k < spec.size; k += 1) {
        const idx = (horiz ? r : r + k) * 8 + (horiz ? c + k : c)
        cells.push(idx)
      }
      if (cells.every((idx) => !occupied.has(idx))) {
        cells.forEach((idx) => occupied.add(idx))
        fleet.push({ name: spec.name, size: spec.size, cells })
        placed = true
      }
    }
  }
  return fleet
}

export function BattleshipGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const phase = String(st.phase ?? 'setup')
  const fleets = ((st.fleets ?? {}) as Record<string, ShipPlacement[]>)
  const ready = ((st.ready ?? {}) as Record<string, boolean>)
  const shots = ((st.shots ?? {}) as Record<string, number[]>)
  const lastNote = String(st.lastNote ?? '')

  const [draftFleet, setDraftFleet] = useState<ShipPlacement[]>(() => fleets[userId] ?? generateRandomFleet())
  const [selectedShipIdx, setSelectedShipIdx] = useState(0)
  const [horizontal, setHorizontal] = useState(true)

  const amIReady = Boolean(ready[userId])
  const partnerReady = Boolean(ready[partnerId])

  function placeDraftShipAt(cellIdx: number) {
    if (amIReady) return
    const spec = FLEET_SPECS[selectedShipIdx]
    if (!spec) return
    const r = Math.floor(cellIdx / 8)
    const c = cellIdx % 8
    if (horizontal && c + spec.size > 8) return
    if (!horizontal && r + spec.size > 8) return

    const newCells: number[] = []
    for (let k = 0; k < spec.size; k += 1) {
      newCells.push((horizontal ? r : r + k) * 8 + (horizontal ? c + k : c))
    }

    const otherOccupied = new Set(
      draftFleet.filter((_, idx) => idx !== selectedShipIdx).flatMap((s) => s.cells),
    )
    if (newCells.some((idx) => otherOccupied.has(idx))) return

    setDraftFleet((prev) => {
      const copy = [...prev]
      copy[selectedShipIdx] = { name: spec.name, size: spec.size, cells: newCells }
      return copy
    })
  }

  async function lockInFleet() {
    if (busy || amIReady || draftFleet.length < FLEET_SPECS.length) return
    const nextFleets = { ...fleets, [userId]: draftFleet }
    const nextReady = { ...ready, [userId]: true }
    const bothReady = Boolean(nextReady[userId] && nextReady[partnerId])

    await commitMove({
      nextState: {
        ...st,
        fleets: nextFleets as unknown as Json,
        ready: nextReady,
        phase: bothReady ? 'battle' : 'setup',
        lastNote: bothReady ? 'Both fleets deployed — fire away!' : 'Waiting for partner to deploy fleet…',
      } as Record<string, Json>,
      nextTurnUserId: bothReady ? p1 : null,
      pushBody: bothReady
        ? 'Both Battleship fleets are locked in — battle begins!'
        : 'Fleet deployed! Lock in yours to start Battleship.',
    })
  }

  async function fireTorpedo(cellIdx: number) {
    if (!myTurn || busy || phase !== 'battle' || session.status !== 'active') return
    const myShots = shots[userId] ?? []
    if (myShots.includes(cellIdx)) return

    const nextMyShots = [...myShots, cellIdx]
    const enemyFleet = fleets[partnerId] ?? []
    const hitShip = enemyFleet.find((ship) => ship.cells.includes(cellIdx))
    const isSunk = Boolean(hitShip && hitShip.cells.every((c) => nextMyShots.includes(c)))
    const allEnemyCells = enemyFleet.flatMap((s) => s.cells)
    const victory = allEnemyCells.length > 0 && allEnemyCells.every((c) => nextMyShots.includes(c))

    const note = victory
      ? `Direct hit! All of ${partnerName}’s ships sunk!`
      : isSunk
        ? `Direct hit — you sank ${partnerName}’s ${hitShip!.name}!`
        : hitShip
          ? 'Direct hit! 💥'
          : 'Splash… miss!'

    await commitMove({
      nextState: {
        ...st,
        shots: { ...shots, [userId]: nextMyShots },
        lastNote: note,
      } as Record<string, Json>,
      nextTurnUserId: victory ? null : partnerId,
      status: victory ? 'completed' : 'active',
      winnerUserId: victory ? userId : null,
    })
  }

  if (phase === 'setup') {
    const draftMap = new Map<number, number>()
    draftFleet.forEach((ship, sIdx) => ship.cells.forEach((c) => draftMap.set(c, sIdx)))

    return (
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink dark:text-warm-100">
            {amIReady ? `Fleet hidden! Waiting on ${partnerName}…` : 'Position your 4 ships'}
          </p>
          {!amIReady && (
            <div className="flex gap-1.5">
              <button
                className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
                onClick={() => setHorizontal((h) => !h)}
                type="button"
              >
                <RotateCw className="h-3 w-3" /> {horizontal ? 'Horizontal' : 'Vertical'}
              </button>
              <button
                className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-3 py-1 text-xs font-semibold text-ink dark:bg-white/10 dark:text-warm-100"
                onClick={() => setDraftFleet(generateRandomFleet())}
                type="button"
              >
                <Shuffle className="h-3 w-3" /> Shuffle
              </button>
            </div>
          )}
        </div>

        {!amIReady && (
          <div className="flex flex-wrap gap-1.5">
            {FLEET_SPECS.map((spec, idx) => (
              <button
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedShipIdx === idx
                    ? 'bg-accent text-white'
                    : 'bg-black/[0.04] text-muted dark:bg-white/10'
                }`}
                key={spec.name}
                onClick={() => setSelectedShipIdx(idx)}
                type="button"
              >
                {spec.name} ({spec.size})
              </button>
            ))}
          </div>
        )}

        <div className="mx-auto grid max-w-xs grid-cols-8 gap-1 rounded-2xl bg-sage/15 p-2">
          {Array.from({ length: 64 }, (_, idx) => {
            const ownerIdx = draftMap.get(idx)
            const hasShip = ownerIdx !== undefined
            return (
              <button
                aria-label={`Grid cell ${idx + 1}`}
                className={`aspect-square rounded-md text-xs font-bold transition ${
                  hasShip
                    ? ownerIdx === selectedShipIdx && !amIReady
                      ? 'bg-accent text-white'
                      : 'bg-sage text-white'
                    : 'bg-card/85 hover:bg-accent/15 dark:bg-plum/85'
                }`}
                disabled={amIReady}
                key={idx}
                onClick={() => placeDraftShipAt(idx)}
                type="button"
              />
            )
          })}
        </div>

        {!amIReady ? (
          <Button busy={busy} className="w-full" onClick={() => void lockInFleet()} type="button">
            Lock in secret fleet ({partnerReady ? 'Start battle!' : 'Ready'})
          </Button>
        ) : (
          <p className="text-center text-xs text-muted">
            Your ships are encrypted in fog of war until {partnerName} finishes deploying.
          </p>
        )}
      </Card>
    )
  }

  const myShots = new Set(shots[userId] ?? [])
  const partnerShots = new Set(shots[partnerId] ?? [])
  const enemyFleet = fleets[partnerId] ?? []
  const myFleet = fleets[userId] ?? []
  const enemyCells = new Set(enemyFleet.flatMap((s) => s.cells))
  const myCells = new Set(myFleet.flatMap((s) => s.cells))
  const revealEnemy = session.status === 'completed'

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink dark:text-warm-100">
            <Target className="h-4 w-4 text-terracotta" /> {partnerName}’s Waters
          </span>
          <span className="text-muted">{lastNote}</span>
        </div>

        <div className="mx-auto grid max-w-xs grid-cols-8 gap-1 rounded-2xl bg-terracotta/10 p-2">
          {Array.from({ length: 64 }, (_, idx) => {
            const fired = myShots.has(idx)
            const hit = fired && enemyCells.has(idx)
            const peek = !fired && revealEnemy && enemyCells.has(idx)
            return (
              <button
                aria-label={`Strike cell ${idx + 1}`}
                className={`grid aspect-square place-items-center rounded-md text-xs font-bold transition ${
                  hit
                    ? 'bg-terracotta text-white'
                    : fired
                      ? 'bg-black/15 text-muted dark:bg-white/10'
                      : peek
                        ? 'bg-sage/40'
                        : 'bg-card hover:bg-accent/20 dark:bg-plum'
                }`}
                disabled={!myTurn || busy || fired || session.status !== 'active'}
                key={idx}
                onClick={() => void fireTorpedo(idx)}
                type="button"
              >
                {hit ? '💥' : fired ? '•' : ''}
              </button>
            )
          })}
        </div>
      </Card>

      <Card className="space-y-2">
        <p className="text-xs font-semibold text-muted">Your Fleet (Defense Radar)</p>
        <div className="mx-auto grid max-w-[220px] grid-cols-8 gap-1 rounded-xl bg-sage/10 p-1.5">
          {Array.from({ length: 64 }, (_, idx) => {
            const hasMine = myCells.has(idx)
            const struck = partnerShots.has(idx)
            return (
              <div
                className={`grid aspect-square place-items-center rounded text-[10px] ${
                  hasMine && struck
                    ? 'bg-red-600 text-white'
                    : hasMine
                      ? 'bg-sage text-white'
                      : struck
                        ? 'bg-black/15 dark:bg-white/10'
                        : 'bg-card/80 dark:bg-plum/70'
                }`}
                key={idx}
              >
                {hasMine && struck ? '✕' : struck ? '•' : ''}
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

// ============================================================================
// 7. CHECKERS (8x8 with Kings & Multi-Jumps)
// ============================================================================
interface CheckerMove {
  from: [number, number]
  to: [number, number]
  captured: [number, number] | null
}

function isPlayerPiece(val: number, pNum: 1 | 2): boolean {
  return pNum === 1 ? val === 1 || val === 3 : val === 2 || val === 4
}

function isKingPiece(val: number): boolean {
  return val === 3 || val === 4
}

function getPieceMoves(board: number[][], r: number, c: number, pNum: 1 | 2): CheckerMove[] {
  const val = board[r][c]
  if (!isPlayerPiece(val, pNum)) return []
  const opp: 1 | 2 = pNum === 1 ? 2 : 1
  const forward = pNum === 1 ? -1 : 1
  const rowDirs = isKingPiece(val) ? [-1, 1] : [forward]

  const moves: CheckerMove[] = []
  for (const dr of rowDirs) {
    for (const dc of [-1, 1]) {
      const nr = r + dr
      const nc = c + dc
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        if (board[nr][nc] === 0) {
          moves.push({ from: [r, c], to: [nr, nc], captured: null })
        } else if (isPlayerPiece(board[nr][nc], opp)) {
          const jr = r + dr * 2
          const jc = c + dc * 2
          if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && board[jr][jc] === 0) {
            moves.push({ from: [r, c], to: [jr, jc], captured: [nr, nc] })
          }
        }
      }
    }
  }
  return moves
}

function getAllCheckersMoves(board: number[][], pNum: 1 | 2, mustFrom: [number, number] | null): CheckerMove[] {
  if (mustFrom) {
    return getPieceMoves(board, mustFrom[0], mustFrom[1], pNum).filter((m) => Boolean(m.captured))
  }
  const all: CheckerMove[] = []
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      all.push(...getPieceMoves(board, r, c, pNum))
    }
  }
  const jumps = all.filter((m) => Boolean(m.captured))
  return jumps.length > 0 ? jumps : all
}

export function CheckersGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const myNum: 1 | 2 = userId === p1 ? 1 : 2
  const oppNum: 1 | 2 = myNum === 1 ? 2 : 1
  const board = (Array.isArray(st.board) ? st.board : []) as number[][]
  const mustContinueFrom = (Array.isArray(st.mustContinueFrom) ? st.mustContinueFrom : null) as [number, number] | null

  const [selected, setSelected] = useState<[number, number] | null>(null)

  const legalMoves = useMemo(
    () => (myTurn && board.length === 8 ? getAllCheckersMoves(board, myNum, mustContinueFrom) : []),
    [board, myNum, myTurn, mustContinueFrom],
  )

  const activeOrigin = mustContinueFrom ?? selected
  const destMoves = useMemo(
    () =>
      activeOrigin
        ? legalMoves.filter((m) => m.from[0] === activeOrigin[0] && m.from[1] === activeOrigin[1])
        : [],
    [legalMoves, activeOrigin],
  )

  async function tapSquare(r: number, c: number) {
    if (!myTurn || busy || session.status !== 'active') return

    const matchingDest = destMoves.find((m) => m.to[0] === r && m.to[1] === c)
    if (matchingDest) {
      const next = board.map((row) => [...row])
      const [fr, fc] = matchingDest.from
      let piece = next[fr][fc]
      next[fr][fc] = 0
      if (matchingDest.captured) {
        next[matchingDest.captured[0]][matchingDest.captured[1]] = 0
      }

      let crownedNow = false
      if (myNum === 1 && r === 0 && piece === 1) {
        piece = 3
        crownedNow = true
      } else if (myNum === 2 && r === 7 && piece === 2) {
        piece = 4
        crownedNow = true
      }
      next[r][c] = piece
      setSelected(null)

      // Check multi-jump continuation (stops if newly crowned per classic rules)
      const followUpJumps =
        matchingDest.captured && !crownedNow
          ? getPieceMoves(next, r, c, myNum).filter((m) => Boolean(m.captured))
          : []

      if (followUpJumps.length > 0) {
        await commitMove({
          nextState: { ...st, board: next, mustContinueFrom: [r, c] } as Record<string, Json>,
          nextTurnUserId: userId,
          silentPush: true,
        })
        return
      }

      const oppMoves = getAllCheckersMoves(next, oppNum, null)
      const victory = oppMoves.length === 0

      await commitMove({
        nextState: { ...st, board: next, mustContinueFrom: null } as Record<string, Json>,
        nextTurnUserId: victory ? null : partnerId,
        status: victory ? 'completed' : 'active',
        winnerUserId: victory ? userId : null,
      })
      return
    }

    if (!mustContinueFrom && legalMoves.some((m) => m.from[0] === r && m.from[1] === c)) {
      setSelected([r, c])
    }
  }

  // Flip visual rows for P2 so your own pieces start at the bottom
  const rowIndices = myNum === 1 ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]
  const colIndices = myNum === 1 ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted">
        <span className="font-semibold text-terracotta">
          You ({myNum === 1 ? 'Terracotta' : 'Sage'})
        </span>
        <span>{mustContinueFrom ? 'Multi-jump available!' : 'Jumps are mandatory when open'}</span>
        <span className="font-semibold text-sage">{partnerName}</span>
      </div>

      <div className="mx-auto grid max-w-sm grid-cols-8 overflow-hidden rounded-2xl ring-1 ring-black/10 dark:ring-white/10">
        {rowIndices.map((r) =>
          colIndices.map((c) => {
            const dark = (r + c) % 2 === 1
            const val = board[r]?.[c] ?? 0
            const isOrigin = activeOrigin?.[0] === r && activeOrigin?.[1] === c
            const isDest = destMoves.some((m) => m.to[0] === r && m.to[1] === c)
            const canSelect = legalMoves.some((m) => m.from[0] === r && m.from[1] === c)

            return (
              <button
                aria-label={`Square ${r + 1},${c + 1}`}
                className={`grid aspect-square place-items-center transition ${
                  dark ? 'bg-[#d4c3ad] dark:bg-[#4b4150]' : 'bg-[#f8f3ea] dark:bg-[#322b36]'
                } ${isOrigin ? 'ring-2 ring-inset ring-accent' : ''}`}
                disabled={!myTurn || busy || (!canSelect && !isDest)}
                key={`${r}-${c}`}
                onClick={() => void tapSquare(r, c)}
                type="button"
              >
                {val !== 0 ? (
                  <span
                    className={`grid h-4/5 w-4/5 place-items-center rounded-full text-xs font-bold text-white shadow ${
                      val === 1 || val === 3 ? 'bg-terracotta' : 'bg-sage'
                    } ${canSelect && myTurn ? 'ring-2 ring-white/80' : ''}`}
                  >
                    {isKingPiece(val) ? '♛' : ''}
                  </span>
                ) : isDest ? (
                  <span className="h-3 w-3 rounded-full bg-accent shadow-sm" />
                ) : null}
              </button>
            )
          }),
        )}
      </div>
    </Card>
  )
}

// ============================================================================
// 8. MANCALA (6-Pit Board + Captures + Extra Turns)
// ============================================================================
export function MancalaGame({ session, userId, partnerId, partnerName, myTurn, busy, commitMove }: GameRendererProps) {
  const st = session.state_json as Record<string, unknown>
  const p1 = String(st.p1 ?? userId)
  const isP1 = userId === p1
  const pits = (Array.isArray(st.pits) ? st.pits : [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]) as number[]
  const lastNote = String(st.lastNote ?? '')

  const myIndices = isP1 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]
  const oppIndicesTopRow = isP1 ? [12, 11, 10, 9, 8, 7] : [5, 4, 3, 2, 1, 0]
  const myStoreIdx = isP1 ? 6 : 13
  const oppStoreIdx = isP1 ? 13 : 6

  async function sowPit(pitIdx: number) {
    if (!myTurn || busy || session.status !== 'active') return
    if (!myIndices.includes(pitIdx) || pits[pitIdx] <= 0) return

    const next = [...pits]
    let stones = next[pitIdx]
    next[pitIdx] = 0
    let cursor = pitIdx

    while (stones > 0) {
      cursor = (cursor + 1) % 14
      if (cursor === oppStoreIdx) continue
      next[cursor] += 1
      stones -= 1
    }

    let note = 'Pebbles sown.'
    const extraTurn = cursor === myStoreIdx
    if (extraTurn) {
      note = 'Landed in your store — bonus turn! ♡'
    } else if (myIndices.includes(cursor) && next[cursor] === 1) {
      const oppositeIdx = 12 - cursor
      if (next[oppositeIdx] > 0) {
        const captured = next[oppositeIdx] + 1
        next[oppositeIdx] = 0
        next[cursor] = 0
        next[myStoreIdx] += captured
        note = `Captured ${captured} pebbles across the board!`
      }
    }

    const p1SideEmpty = [0, 1, 2, 3, 4, 5].every((i) => next[i] === 0)
    const p2SideEmpty = [7, 8, 9, 10, 11, 12].every((i) => next[i] === 0)
    const finished = p1SideEmpty || p2SideEmpty

    let winnerId: string | null = null
    if (finished) {
      for (const i of [0, 1, 2, 3, 4, 5]) {
        next[6] += next[i]
        next[i] = 0
      }
      for (const i of [7, 8, 9, 10, 11, 12]) {
        next[13] += next[i]
        next[i] = 0
      }
      if (next[6] > next[13]) winnerId = p1
      else if (next[13] > next[6]) winnerId = isP1 ? partnerId : userId
      note = 'All pits swept into stores!'
    }

    await commitMove({
      nextState: { ...st, pits: next, lastNote: note } as Record<string, Json>,
      nextTurnUserId: finished ? null : extraTurn ? userId : partnerId,
      status: finished ? 'completed' : 'active',
      winnerUserId: winnerId,
      silentPush: extraTurn && !finished,
    })
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{partnerName}’s row (top)</span>
        <span className="font-medium text-accent">{lastNote}</span>
      </div>

      <div className="grid grid-cols-[3.2rem_1fr_3.2rem] items-stretch gap-2 rounded-3xl bg-[#e9decb] p-3 dark:bg-[#3f3542] sm:grid-cols-[4rem_1fr_4rem]">
        {/* Partner Store (Left) */}
        <div className="flex flex-col items-center justify-center rounded-2xl bg-card/80 p-2 text-center shadow-inner dark:bg-plum/80">
          <span className="text-[10px] font-medium text-muted">{partnerName}</span>
          <span className="mt-1 font-display text-2xl font-bold text-sage">{pits[oppStoreIdx]}</span>
        </div>

        {/* Center 2x6 Pits */}
        <div className="space-y-2">
          <div className="grid grid-cols-6 gap-1.5">
            {oppIndicesTopRow.map((idx) => (
              <div
                className="grid aspect-square place-items-center rounded-full bg-card/60 text-sm font-semibold text-muted shadow-inner dark:bg-plum/60"
                key={idx}
              >
                {pits[idx]}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {myIndices.map((idx) => {
              const count = pits[idx]
              const clickable = myTurn && !busy && session.status === 'active' && count > 0
              return (
                <button
                  aria-label={`Your pit with ${count} pebbles`}
                  className={`grid aspect-square place-items-center rounded-full text-sm font-bold shadow-inner transition ${
                    clickable
                      ? 'bg-card text-terracotta ring-2 ring-terracotta/40 hover:bg-terracotta hover:text-white dark:bg-plum'
                      : 'bg-card/70 text-muted dark:bg-plum/70'
                  }`}
                  disabled={!clickable}
                  key={idx}
                  onClick={() => void sowPit(idx)}
                  type="button"
                >
                  {count}
                </button>
              )
            })}
          </div>
        </div>

        {/* My Store (Right) */}
        <div className="flex flex-col items-center justify-center rounded-2xl bg-card/90 p-2 text-center shadow-inner ring-1 ring-terracotta/30 dark:bg-plum/90">
          <span className="text-[10px] font-semibold text-terracotta">You</span>
          <span className="mt-1 font-display text-2xl font-bold text-terracotta">{pits[myStoreIdx]}</span>
        </div>
      </div>
    </Card>
  )
}
