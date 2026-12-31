import {
  applyMove, colorOf, inCheck, legalMoves, typeOf, type Position,
} from '../game/rules';

/**
 * A small built-in player, used only when the browser cannot run Fairy-Stockfish
 * (for example inside some apps' built-in browsers).
 */
const VALUE = { p: 100, n: 300, b: 310, r: 450, q: 850, k: 0 };
const MATE = 100_000;

function evaluate(pos: Position): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = pos.board[sq];
    if (!piece) continue;
    const file = sq & 7;
    const rank = sq >> 3;
    const centre = 6 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
    const type = typeOf(piece);
    const value = VALUE[type] + centre * (type === 'k' ? -8 : type === 'n' || type === 'b' ? 8 : 3);
    score += colorOf(piece) === pos.turn ? value : -value;
  }
  return score;
}

class OutOfTime extends Error {}

export function chooseMove(root: Position, depth: number, budgetMs: number): string | null {
  const deadline = Date.now() + budgetMs;
  const captures = (pos: Position, move: string) => (pos.board[move.charCodeAt(2) - 97 + (move.charCodeAt(3) - 49) * 8] ? 1 : 0);
  const ordered = (pos: Position) => legalMoves(pos).sort((a, b) => captures(pos, b) - captures(pos, a));

  const search = (pos: Position, left: number, alpha: number, beta: number): number => {
    if (Date.now() > deadline) throw new OutOfTime();
    if (left === 0) return evaluate(pos);
    const moves = ordered(pos);
    if (!moves.length) return inCheck(pos) ? -MATE - left : 0;
    for (const move of moves) {
      alpha = Math.max(alpha, -search(applyMove(pos, move).position, left - 1, -beta, -alpha));
      if (alpha >= beta) break;
    }
    return alpha;
  };

  const moves = ordered(root);
  let best = moves[0] ?? null;
  try {
    for (let d = 1; d <= depth; d++) {
      let alpha = -Infinity;
      let choice = best;
      for (const move of moves) {
        const score = -search(applyMove(root, move).position, d - 1, -Infinity, -alpha) + Math.random();
        if (score > alpha) [alpha, choice] = [score, move];
      }
      best = choice;
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
  }
  return best;
}
