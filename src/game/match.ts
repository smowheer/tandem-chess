import {
  applyMove, colorOf, isCheckmate, legalMoves, startPosition, typeOf, type Color, type DropType, type Position,
} from './rules';

/**
 * Seats: 0 = board A white, 1 = board A black, 2 = board B white, 3 = board B black.
 * Teammates sit on different boards with different colours: 0 + 3 against 1 + 2.
 */
export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export type Team = 0 | 1;

export const seatAt = (board: number, color: Color): Seat => (board * 2 + (color === 'w' ? 0 : 1)) as Seat;
export const boardOf = (seat: Seat): 0 | 1 => (seat >> 1) as 0 | 1;
export const seatColor = (seat: Seat): Color => (seat & 1 ? 'b' : 'w');
export const teamOf = (seat: Seat): Team => (seat === 0 || seat === 3 ? 0 : 1);
export const partnerOf = (seat: Seat): Seat => (3 - seat) as Seat;

export interface TimeControl {
  minutes: number;
  increment: number;
}

export interface Result {
  winner: Team | null;
  reason: 'checkmate' | 'time' | 'resigned' | 'aborted';
  /** The player who was mated, ran out of time, or offered to resign. */
  seat: Seat | null;
}

export interface BoardState {
  position: Position;
  lastMove: string | null;
  ply: number;
}

/** Everything about a running match, as plain JSON. */
export interface MatchState {
  boards: [BoardState, BoardState];
  /** Remaining milliseconds per seat, as of `since`. */
  clocks: [number, number, number, number];
  /** When the clock of the player to move on each board started; may lie in the future. */
  since: [number, number];
  increment: number;
  /** Per team, the player who wants to resign and waits for the teammate to agree. */
  resigning: [Seat | null, Seat | null];
  result: Result | null;
}

const newBoard = (): BoardState => ({ position: startPosition(), lastMove: null, ply: 0 });

export function newMatch(time: TimeControl, startAt: number): MatchState {
  const ms = time.minutes * 60_000;
  return {
    boards: [newBoard(), newBoard()],
    clocks: [ms, ms, ms, ms],
    since: [startAt, startAt],
    increment: time.increment * 1000,
    resigning: [null, null],
    result: null,
  };
}

export const seatToMove = (m: MatchState, board: 0 | 1): Seat => seatAt(board, m.boards[board].position.turn);

export function clocksAt(m: MatchState, now: number): MatchState['clocks'] {
  const clocks = [...m.clocks] as MatchState['clocks'];
  if (!m.result) {
    for (const board of [0, 1] as const) {
      const seat = seatToMove(m, board);
      clocks[seat] = Math.max(0, clocks[seat] - Math.max(0, now - m.since[board]));
    }
  }
  return clocks;
}

function finish(m: MatchState, now: number, result: Result): void {
  m.clocks = clocksAt(m, now);
  m.result = result;
}

/** Ends the match if somebody's time is up. Returns true if it did. */
export function checkTime(m: MatchState, now: number): boolean {
  if (m.result) return false;
  const clocks = clocksAt(m, now);
  const seats = ([0, 1] as const).map((b) => seatToMove(m, b)).filter((s) => clocks[s] <= 0);
  if (!seats.length) return false;
  // If both ran out between two checks, the one who ran out first loses.
  const overdue = (s: Seat) => now - m.since[boardOf(s)] - m.clocks[s];
  const seat = seats.sort((a, b) => overdue(b) - overdue(a))[0];
  finish(m, now, { winner: (1 - teamOf(seat)) as Team, reason: 'time', seat });
  return true;
}

export function abort(m: MatchState, now: number): void {
  if (!m.result) finish(m, now, { winner: null, reason: 'aborted', seat: null });
}

/** Offers to resign, or agrees to the teammate's offer. Both teammates have to want it. */
export function resign(m: MatchState, seat: Seat, now: number): void {
  if (m.result) return;
  const team = teamOf(seat);
  const first = m.resigning[team];
  if (first === partnerOf(seat)) finish(m, now, { winner: (1 - team) as Team, reason: 'resigned', seat: first });
  else m.resigning[team] = seat;
}

/** Withdraws the team's offer to resign: by the player who made it, or as the teammate's "no". */
export function playOn(m: MatchState, seat: Seat): void {
  m.resigning[teamOf(seat)] = null;
}

/** Plays a move for a seat. Returns false, and changes nothing, if it is not allowed. */
export function play(m: MatchState, seat: Seat, move: string, now: number): boolean {
  const index = boardOf(seat);
  const board = m.boards[index];
  // Before the start nobody moves. The countdown after an interruption does not stop anyone.
  if (m.result || (now < m.since[index] && board.ply === 0) || seatToMove(m, index) !== seat) return false;
  if (checkTime(m, now)) return false;
  if (!legalMoves(board.position).includes(move)) return false;

  m.clocks[seat] = clocksAt(m, now)[seat] + m.increment;
  m.since[index] = Math.max(now, m.since[index]);

  const { position, removed } = applyMove(board.position, move);
  board.position = position;
  board.lastMove = move;
  board.ply++;
  const hands = m.boards[1 - index].position.hands;
  for (const piece of removed) hands[colorOf(piece)][typeOf(piece) as DropType]++;

  if (isCheckmate(position)) {
    finish(m, now, { winner: teamOf(seat), reason: 'checkmate', seat: seatAt(index, position.turn) });
  }
  return true;
}

