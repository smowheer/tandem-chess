/** The house rules of tandem chess. Change them here. */
export const RULES = {
  /** Ranks (counted from the player's own side, 1-8) on which a pawn may be dropped. */
  pawnDropRanks: { min: 2, max: 7 },
};

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type DropType = Exclude<PieceType, 'k'>;
export type Hand = Record<DropType, number>;

export const DROP_TYPES: readonly DropType[] = ['q', 'r', 'b', 'n', 'p'];

/** One board. Squares run from a1 = 0 to h8 = 63; white pieces are upper case. */
export interface Position {
  board: (string | null)[];
  turn: Color;
  castling: string;
  ep: number | null;
  hands: Record<Color, Hand>;
  fullmove: number;
}

export interface Applied {
  position: Position;
  /**
   * Pieces that left this board. A piece always goes to the player of its own colour on the
   * other board. That single rule covers both a capture (it goes to the capturer's teammate)
   * and a pawn reaching the far side (it goes to the opponent's teammate).
   */
  removed: string[];
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const colorOf = (piece: string): Color => (piece < 'a' ? 'w' : 'b');
export const typeOf = (piece: string): PieceType => piece.toLowerCase() as PieceType;
export const pieceOf = (c: Color, t: PieceType): string => (c === 'w' ? t.toUpperCase() : t);
export const squareName = (sq: number): string => 'abcdefgh'[sq & 7] + String((sq >> 3) + 1);
export const squareIndex = (name: string): number =>
  name.charCodeAt(0) - 97 + (name.charCodeAt(1) - 49) * 8;

export const emptyHand = (): Hand => ({ q: 0, r: 0, b: 0, n: 0, p: 0 });

export function startPosition(): Position {
  return parseFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1');
}

export function parseFen(fen: string): Position {
  const [placement, turn, castling, ep, , fullmove] = fen.split(' ');
  const [rows, inHand = ''] = placement.replace(']', '').split('[');
  const board: (string | null)[] = Array(64).fill(null);
  rows.split('/').forEach((row, i) => {
    let sq = (7 - i) * 8;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') sq += Number(ch);
      else board[sq++] = ch;
    }
  });
  const hands = { w: emptyHand(), b: emptyHand() };
  for (const ch of inHand) hands[colorOf(ch)][typeOf(ch) as DropType]++;
  return {
    board,
    turn: turn as Color,
    castling: castling === '-' ? '' : castling,
    ep: ep === '-' ? null : squareIndex(ep),
    hands,
    fullmove: Number(fullmove ?? 1),
  };
}

export function toFen(pos: Position): string {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const piece = pos.board[r * 8 + f];
      if (!piece) gap++;
      else {
        if (gap) row += gap;
        gap = 0;
        row += piece;
      }
    }
    rows.push(gap ? row + gap : row);
  }
  let inHand = '';
  for (const c of ['w', 'b'] as const) {
    for (const t of DROP_TYPES) inHand += pieceOf(c, t).repeat(pos.hands[c][t]);
  }
  const ep = pos.ep === null ? '-' : squareName(pos.ep);
  return `${rows.join('/')}[${inHand}] ${pos.turn} ${pos.castling || '-'} ${ep} 0 ${pos.fullmove}`;
}

type Step = readonly [number, number];
const STRAIGHT: readonly Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL: readonly Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL: readonly Step[] = [...STRAIGHT, ...DIAGONAL];
const KNIGHT: readonly Step[] = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

/** The square one step away, or -1 when that is off the board. */
function step(sq: number, [df, dr]: Step): number {
  const f = (sq & 7) + df;
  const r = (sq >> 3) + dr;
  return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
}

export function isAttacked(board: Position['board'], sq: number, by: Color): boolean {
  for (const d of KNIGHT) {
    const s = step(sq, d);
    if (s >= 0 && board[s] === pieceOf(by, 'n')) return true;
  }
  const behind = by === 'w' ? -1 : 1;
  for (const df of [-1, 1]) {
    const s = step(sq, [df, behind]);
    if (s >= 0 && board[s] === pieceOf(by, 'p')) return true;
  }
  for (const d of ALL) {
    const slider = pieceOf(by, d[0] && d[1] ? 'b' : 'r');
    let s = step(sq, d);
    if (s >= 0 && board[s] === pieceOf(by, 'k')) return true;
    while (s >= 0) {
      const piece = board[s];
      if (piece) {
        if (piece === slider || piece === pieceOf(by, 'q')) return true;
        break;
      }
      s = step(s, d);
    }
  }
  return false;
}

export function inCheck(pos: Position, color: Color = pos.turn): boolean {
  const king = pos.board.indexOf(pieceOf(color, 'k'));
  return king >= 0 && isAttacked(pos.board, king, other(color));
}

function pseudoMoves(pos: Position): string[] {
  const { board, turn } = pos;
  const moves: string[] = [];
  const add = (from: number, to: number) => moves.push(squareName(from) + squareName(to));

  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || colorOf(piece) !== turn) continue;
    const type = typeOf(piece);
    if (type === 'p') {
      const up = turn === 'w' ? 1 : -1;
      const one = step(from, [0, up]);
      if (one >= 0 && !board[one]) {
        add(from, one);
        const two = step(one, [0, up]);
        if (from >> 3 === (turn === 'w' ? 1 : 6) && !board[two]) add(from, two);
      }
      for (const df of [-1, 1]) {
        const to = step(from, [df, up]);
        if (to < 0) continue;
        const target = board[to];
        if (target ? colorOf(target) !== turn : to === pos.ep) add(from, to);
      }
      continue;
    }
    const steps = type === 'n' ? KNIGHT : type === 'b' ? DIAGONAL : type === 'r' ? STRAIGHT : ALL;
    const slides = type === 'b' || type === 'r' || type === 'q';
    for (const d of steps) {
      let to = step(from, d);
      while (to >= 0) {
        const target = board[to];
        if (!target || colorOf(target) !== turn) add(from, to);
        if (target || !slides) break;
        to = step(to, d);
      }
    }
    if (type === 'k') {
      const enemy = other(turn);
      const free = (...offsets: number[]) => offsets.every((o) => !board[from + o]);
      const safe = (...offsets: number[]) => offsets.every((o) => !isAttacked(board, from + o, enemy));
      if (pos.castling.includes(pieceOf(turn, 'k')) && free(1, 2) && safe(0, 1, 2)) add(from, from + 2);
      if (pos.castling.includes(pieceOf(turn, 'q')) && free(-1, -2, -3) && safe(0, -1, -2)) add(from, from - 2);
    }
  }

  for (const type of DROP_TYPES) {
    if (!pos.hands[turn][type]) continue;
    for (let to = 0; to < 64; to++) {
      if (board[to]) continue;
      if (type === 'p') {
        const rank = turn === 'w' ? (to >> 3) + 1 : 8 - (to >> 3);
        if (rank < RULES.pawnDropRanks.min || rank > RULES.pawnDropRanks.max) continue;
      }
      moves.push(`${type.toUpperCase()}@${squareName(to)}`);
    }
  }
  return moves;
}

/** Squares whose piece moving or being captured ends a castling right. */
const CASTLING_SQUARES: Record<number, string> = { 0: 'Q', 4: 'KQ', 7: 'K', 56: 'q', 60: 'kq', 63: 'k' };

/** Plays a move without checking that it is legal. */
export function applyMove(pos: Position, move: string): Applied {
  const { turn } = pos;
  const board = pos.board.slice();
  const hands = { w: { ...pos.hands.w }, b: { ...pos.hands.b } };
  const removed: string[] = [];
  let castling = pos.castling;
  let ep: number | null = null;

  if (move[1] === '@') {
    const type = move[0].toLowerCase() as DropType;
    hands[turn][type]--;
    board[squareIndex(move.slice(2))] = pieceOf(turn, type);
  } else {
    const from = squareIndex(move);
    const to = squareIndex(move.slice(2));
    const piece = board[from]!;
    const type = typeOf(piece);
    if (board[to]) removed.push(board[to]!);
    board[from] = null;
    board[to] = piece;
    if (type === 'p') {
      if (to === pos.ep) {
        const victim = to + (turn === 'w' ? -8 : 8);
        removed.push(board[victim]!);
        board[victim] = null;
      }
      if (Math.abs(to - from) === 16) ep = (from + to) / 2;
      if (to >> 3 === (turn === 'w' ? 7 : 0)) {
        removed.push(piece);
        board[to] = null;
      }
    }
    if (type === 'k' && Math.abs(to - from) === 2) {
      const [rookFrom, rookTo] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }
    for (const sq of [from, to]) {
      for (const right of CASTLING_SQUARES[sq] ?? '') castling = castling.replace(right, '');
    }
  }
  return {
    position: {
      board,
      turn: other(turn),
      castling,
      ep,
      hands,
      fullmove: pos.fullmove + (turn === 'b' ? 1 : 0),
    },
    removed,
  };
}

export function legalMoves(pos: Position): string[] {
  // A drop never exposes the own king, so it only needs checking when it has to block a check.
  const dropsAreSafe = !inCheck(pos);
  return pseudoMoves(pos).filter((move) => (dropsAreSafe && move[1] === '@') || !inCheck(applyMove(pos, move).position, pos.turn));
}

/**
 * Whether the player to move is mated: in check, with no legal move, and no piece that the
 * teammate could still send would block the check. A player who is merely stuck (including in
 * what would be stalemate) waits for a piece while the clock runs. Repeating moves is allowed.
 */
export function isCheckmate(pos: Position): boolean {
  if (!inCheck(pos) || legalMoves(pos).length) return false;
  const anything = { q: 1, r: 1, b: 1, n: 1, p: 1 };
  return !legalMoves({ ...pos, hands: { ...pos.hands, [pos.turn]: anything } }).length;
}
