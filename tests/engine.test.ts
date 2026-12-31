import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { candidateMoves } from '../src/bot/engine';
import { chooseMove } from '../src/bot/fallback';
import { VARIANT_INI } from '../src/bot/variant';
import { newMatch, play, seatToMove } from '../src/game/match';
import { applyMove, isCheckmate, parseFen, toFen } from '../src/game/rules';

/** Starts the real engine, set up as in the browser. */
async function startEngine() {
  const saved = globalThis.fetch;
  delete (globalThis as any).fetch; // see rules.test.ts
  const engine = await createRequire(import.meta.url)('fairy-stockfish-nnue.wasm/stockfish.js')();
  globalThis.fetch = saved;
  const lines: string[] = [];
  let answer: (line: string) => void = () => {};
  engine.addMessageListener((line: string) => {
    lines.push(line);
    if (line.startsWith('bestmove')) answer(line.split(' ')[1]);
  });
  engine.FS.writeFile('/tandem.ini', VARIANT_INI);
  engine.postMessage('setoption name VariantPath value /tandem.ini');
  engine.postMessage('setoption name UCI_Variant value tandem');
  engine.postMessage('setoption name Use NNUE value false');
  return {
    lines,
    go: (fen: string, moves: string[], ms: number) => new Promise<string>((resolve) => {
      answer = resolve;
      engine.postMessage(`position fen ${fen}`);
      engine.postMessage(`go movetime ${ms} searchmoves ${moves.join(' ')}`);
    }),
  };
}

describe('bots', () => {
  it('Fairy-Stockfish plays whole matches with legal moves only, and finds a mate by a drop', async () => {
    const engine = await startEngine();
    for (let game = 0; game < 2; game++) {
      const m = newMatch({ minutes: 5, increment: 0 }, 0);
      let drops = 0;
      for (let turn = 0; !m.result && turn < 600; turn++) {
        const board = (turn % 2) as 0 | 1;
        const { position } = m.boards[board];
        const moves = candidateMoves(position);
        if (!moves.length) continue; // waits for a piece
        const move = await engine.go(toFen(position), moves, 15);
        expect(moves, toFen(position)).toContain(move);
        expect(play(m, seatToMove(m, board), move, 1), move).toBe(true);
        if (move[1] === '@') drops++;
      }
      expect(m.result?.reason).toBe('checkmate');
      expect(drops).toBeGreaterThan(0);
    }
    expect(engine.lines.join('\n')).toContain('info string variant tandem');

    const mating = parseFen('7k/8/5K2/8/8/8/8/8[Q] w - - 0 1');
    const move = await engine.go(toFen(mating), candidateMoves(mating), 100);
    expect(isCheckmate(applyMove(mating, move).position)).toBe(true);
  }, 60_000);

  it('the built-in bot takes a free queen and mates by a drop', () => {
    const free = parseFen('4k3/8/8/3q4/4P3/8/8/4K3[] w - - 0 1');
    expect(chooseMove(free, 2, 3000)).toBe('e4d5');
    const mating = parseFen('7k/8/5K2/8/8/8/8/8[Q] w - - 0 1');
    const move = chooseMove(mating, 2, 3000)!;
    expect(isCheckmate(applyMove(mating, move).position)).toBe(true);
  });

  it('does not walk a pawn onto the last row for nothing', () => {
    const moves = candidateMoves(parseFen('1r2k3/P7/8/8/8/8/8/4K3[] w - - 0 1'));
    expect(moves).toContain('a7b8');
    expect(moves).not.toContain('a7a8');
  });
});
