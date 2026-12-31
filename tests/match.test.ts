import { describe, expect, it } from 'vitest';
import { checkTime, clocksAt, newMatch, partnerOf, play, playOn, resign, seatAt, teamOf, type Seat } from '../src/game/match';
import { parseFen } from '../src/game/rules';

const start = () => newMatch({ minutes: 5, increment: 0 }, 0);

describe('match', () => {
  it('pairs white on one board with black on the other', () => {
    expect(partnerOf(seatAt(0, 'w'))).toBe(seatAt(1, 'b'));
    expect(partnerOf(seatAt(0, 'b'))).toBe(seatAt(1, 'w'));
    for (const s of [0, 1, 2, 3] as Seat[]) expect(teamOf(s)).toBe(teamOf(partnerOf(s)));
  });

  it('hands a captured piece to the teammate, who can drop it', () => {
    const m = start();
    expect(play(m, 0, 'e2e4', 1)).toBe(true);
    expect(play(m, 1, 'd7d5', 2)).toBe(true);
    expect(play(m, 0, 'e4d5', 3)).toBe(true);
    // The black pawn goes to black on board B, the teammate of white on board A.
    expect(m.boards[1].position.hands.b.p).toBe(1);
    expect(m.boards[0].position.hands.b.p + m.boards[0].position.hands.w.p).toBe(0);
    expect(play(m, 2, 'a2a3', 4)).toBe(true);
    expect(play(m, 3, 'P@e4', 5)).toBe(true);
    expect(m.boards[1].position.hands.b.p).toBe(0);
  });

  it('hands a pawn that reaches the far side to the opponent’s teammate', () => {
    const m = start();
    m.boards[0].position = parseFen('4k3/P7/8/8/8/8/8/4K3[] w - - 0 1');
    expect(play(m, 0, 'a7a8', 1)).toBe(true);
    // Black on board A counts as the capturer, so white on board B gets the white pawn.
    expect(m.boards[1].position.hands.w.p).toBe(1);
    expect(m.boards[1].position.hands.b.p).toBe(0);
    expect(m.boards[0].position.hands.w.p + m.boards[0].position.hands.b.p).toBe(0);
  });

  it('rejects moves out of turn, illegal moves and moves before the start', () => {
    const m = newMatch({ minutes: 5, increment: 0 }, 1000);
    expect(play(m, 0, 'e2e4', 500)).toBe(false);
    expect(play(m, 1, 'e7e5', 1500)).toBe(false);
    expect(play(m, 0, 'e2e5', 1500)).toBe(false);
    expect(play(m, 0, 'Q@e4', 1500)).toBe(false);
    expect(play(m, 0, 'e2e4', 1500)).toBe(true);
  });

  it('runs both clocks independently and adds the increment', () => {
    const m = newMatch({ minutes: 1, increment: 2 }, 0);
    play(m, 0, 'e2e4', 10_000);
    expect(clocksAt(m, 15_000)).toEqual([52_000, 55_000, 45_000, 60_000]);
  });

  it('ends the match for the whole team on time', () => {
    const m = newMatch({ minutes: 1, increment: 0 }, 0);
    play(m, 0, 'e2e4', 1000);
    expect(checkTime(m, 59_999)).toBe(false);
    expect(checkTime(m, 60_000)).toBe(true);
    expect(m.result).toEqual({ winner: 0, reason: 'time', seat: 2 });
  });

  it('ends the match on a checkmate that nothing can block', () => {
    const m = start();
    // Scholar's mate: the queen stands next to the king.
    const moves = [[0, 'e2e4'], [1, 'e7e5'], [0, 'd1h5'], [1, 'b8c6'], [0, 'f1c4'], [1, 'g8f6'], [0, 'h5f7']] as const;
    moves.forEach(([seat, move], i) => expect(play(m, seat, move, i + 1)).toBe(true));
    expect(m.result).toEqual({ winner: 0, reason: 'checkmate', seat: 1 });
    expect(play(m, 2, 'e2e4', 9)).toBe(false);
  });

  it('ends the match on a checkmate by a placed piece', () => {
    const m = start();
    m.boards[0].position = parseFen('7k/8/5K2/8/8/8/8/8[Q] w - - 0 1');
    expect(play(m, 0, 'Q@g7', 1)).toBe(true);
    expect(m.result).toEqual({ winner: 0, reason: 'checkmate', seat: 1 });
  });

  it('lets a player in a blockable check wait for a piece, on the clock', () => {
    const m = newMatch({ minutes: 1, increment: 0 }, 0);
    // Fool's mate on board B: only a piece placed on f2 or g3 helps.
    play(m, 2, 'f2f3', 1);
    play(m, 3, 'e7e5', 2);
    play(m, 2, 'g2g4', 3);
    play(m, 3, 'd8h4', 4);
    expect(m.result).toBeNull();
    // The teammate, black on board A, takes a white pawn, which goes to white on board B.
    play(m, 0, 'e2e4', 5);
    play(m, 1, 'd7d5', 6);
    play(m, 0, 'a2a3', 7);
    play(m, 1, 'd5e4', 8);
    play(m, 0, 'b1c3', 9);
    const late = structuredClone(m);
    expect(play(m, 2, 'P@g3', 10)).toBe(true);
    checkTime(late, 59_990);
    expect(late.result).toBeNull();
    checkTime(late, 60_010);
    expect(late.result).toMatchObject({ winner: 0, reason: 'time' });
  });

  it('allows repeating moves', () => {
    const m = start();
    for (let i = 0; i < 5; i++) {
      for (const [seat, move] of [[0, 'g1f3'], [1, 'g8f6'], [0, 'f3g1'], [1, 'f6g8']] as const) {
        expect(play(m, seat, move, 1)).toBe(true);
      }
    }
    expect(m.result).toBeNull();
  });

  it('resigns only when both teammates agree', () => {
    const m = start();
    resign(m, 0, 1);
    resign(m, 0, 2);
    resign(m, 1, 2);
    expect(m.result).toBeNull();
    playOn(m, 3);
    resign(m, 3, 3);
    expect(m.result).toBeNull();
    resign(m, 0, 4);
    expect(m.result).toEqual({ winner: 1, reason: 'resigned', seat: 3 });
  });
});
