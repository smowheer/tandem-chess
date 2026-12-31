import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import { VARIANT_INI } from '../src/bot/variant';
import { applyMove, isCheckmate, legalMoves, parseFen, startPosition, toFen, type Position } from '../src/game/rules';

const perft = (pos: Position, depth: number): number => {
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  return moves.reduce((n, m) => n + perft(applyMove(pos, m).position, depth - 1), 0);
};

describe('move generation', () => {
  it('matches the known chess move counts', () => {
    expect(perft(startPosition(), 3)).toBe(8902);
    const kiwipete = parseFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R[] w KQkq - 0 1');
    expect(perft(kiwipete, 2)).toBe(2039);
    expect(perft(parseFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8[] w - - 0 1'), 4)).toBe(43238);
  });

  describe('against Fairy-Stockfish', () => {
    let ffish: any;
    beforeAll(async () => {
      const require = createRequire(import.meta.url);
      const saved = globalThis.fetch;
      // The Emscripten loader mistakes Node for a browser when fetch exists.
      delete (globalThis as any).fetch;
      ffish = require('ffish');
      await new Promise((resolve) => (ffish.onRuntimeInitialized = resolve));
      globalThis.fetch = saved;
      // Without twoBoards, which adds moves with pieces that have yet to arrive.
      ffish.loadVariantConfig(VARIANT_INI.replace('twoBoards = true\n', ''));
    });

    it('agrees on every position of random games with drops', () => {
      let seed = 7;
      const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      let compared = 0;
      for (let game = 0; game < 15; game++) {
        let pos = startPosition();
        for (let ply = 0; ply < 120; ply++) {
          const moves = legalMoves(pos);
          const board = new ffish.Board('tandem', toFen(pos));
          const theirs: string[] = board.legalMoves().split(' ').filter(Boolean);
          board.delete();
          // Only a pawn move to the last row may differ: ours disappears and cannot block a check.
          const quiet = (m: string) => m[1] === '@' || !(/[18]$/.test(m) && pos.board[at(m)]?.toLowerCase() === 'p');
          expect(moves.filter(quiet).sort(), toFen(pos)).toEqual(theirs.filter(quiet).sort());
          compared++;
          if (!moves.length) break;
          const next = applyMove(pos, moves[random(moves.length)]);
          pos = next.position;
          // Stand-in for the other board: whatever is taken comes back into play here.
          for (const p of next.removed) pos.hands[p < 'a' ? 'w' : 'b'][p.toLowerCase() as 'p']++;
        }
      }
      expect(compared).toBeGreaterThan(1000);
    }, 30_000);
  });
});

const at = (m: string) => m.charCodeAt(0) - 97 + (m.charCodeAt(1) - 49) * 8;

describe('house rules', () => {
  it('removes a pawn that reaches the far side, along with what it captured', () => {
    const pos = parseFen('1r5k/P7/8/8/8/8/8/K7[] w - - 0 1');
    const walked = applyMove(pos, 'a7a8');
    expect(walked.removed).toEqual(['P']);
    expect(walked.position.board[56]).toBeNull();
    expect(applyMove(pos, 'a7b8').removed.sort()).toEqual(['P', 'r']);
  });

  it('does not let a vanishing pawn block a check', () => {
    // The rook on a8 checks the king on h8; g7-g8 would block it if the pawn stayed.
    const pos = parseFen('r6K/6P1/8/8/8/8/8/k7[] w - - 0 1');
    expect(legalMoves(pos)).not.toContain('g7g8');
  });

  it('allows pawn drops on rows 2 to 7 only, also with check', () => {
    const drops = legalMoves(parseFen('4k3/8/8/8/8/8/8/4K3[P] w - - 0 1')).filter((m) => m[1] === '@');
    expect(drops).toContain('P@d7');
    expect(drops).toContain('P@a2');
    expect(drops.some((m) => /[18]$/.test(m))).toBe(false);
  });

  it('waits when a piece from the teammate could still block the check', () => {
    const back = applyMove(parseFen('6k1/5ppp/8/8/8/8/8/K7[R] w - - 0 1'), 'R@a8').position;
    expect(legalMoves(back)).toEqual([]);
    expect(isCheckmate(back)).toBe(false);
    back.hands.b.n = 1;
    expect(legalMoves(back)).toContain('N@f8');
  });

  it('is mate when no drop could block', () => {
    // A dropped queen next to the king, a smothered mate by a knight, and a double check.
    const drop = applyMove(parseFen('6k1/5ppp/8/8/8/8/8/K5R1[Q] w - - 0 1'), 'Q@f8').position;
    expect(isCheckmate(drop)).toBe(false); // the king takes the queen
    expect(isCheckmate(parseFen('6rk/5Npp/8/8/8/8/8/K7[] b - - 0 1'))).toBe(true);
    expect(isCheckmate(parseFen('7k/6Q1/5K2/8/8/8/8/8[] b - - 0 1'))).toBe(true);
  });

  it('is not over when only a pawn could reach a blocking square on the last row', () => {
    // f8 is on the last row, where pawns cannot go, but other pieces can.
    const pos = parseFen('R5k1/5ppp/8/8/8/8/8/K7[p] b - - 0 1');
    expect(legalMoves(pos)).toEqual([]);
    expect(isCheckmate(pos)).toBe(false);
  });

  it('has no stalemate', () => {
    const pos = parseFen('k7/2Q5/1K6/8/8/8/8/8[] b - - 0 1');
    expect(legalMoves(pos)).toEqual([]);
    expect(isCheckmate(pos)).toBe(false);
  });
});
