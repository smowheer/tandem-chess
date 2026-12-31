import { legalMoves, squareIndex, toFen, typeOf, type Position } from '../game/rules';
import type { BotLevel } from '../net/protocol';
import { VARIANT_INI } from './variant';

const LEVELS: Record<BotLevel, { skill: number; movetime: number; depth: number }> = {
  easy: { skill: -8, movetime: 80, depth: 1 },
  medium: { skill: 2, movetime: 200, depth: 2 },
  hard: { skill: 10, movetime: 500, depth: 3 },
  expert: { skill: 20, movetime: 1200, depth: 4 },
};

interface Stockfish {
  postMessage(command: string): void;
  addMessageListener(listener: (line: string) => void): void;
  FS: { writeFile(path: string, data: string): void };
}

declare global {
  interface Window {
    Stockfish?: (options?: object) => Promise<Stockfish>;
  }
}

export interface Bot {
  readonly name: string;
  choose(position: Position, level: BotLevel): Promise<string | null>;
}

/**
 * The moves a bot considers. Walking a pawn onto the last row only gives it away, and the
 * engine does not know that, so such moves are left out while there is anything else.
 */
export function candidateMoves(position: Position): string[] {
  const moves = legalMoves(position);
  const sensible = moves.filter((move) => {
    if (move[1] === '@' || !/[18]$/.test(move)) return true;
    const piece = position.board[squareIndex(move)]!;
    return typeOf(piece) !== 'p' || position.board[squareIndex(move.slice(2))] !== null;
  });
  return sensible.length ? sensible : moves;
}

/** Rejects when an answer takes too long, not counting time the device was asleep. */
function timeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let ticks = ms / 500;
    const timer = setInterval(() => {
      if (--ticks <= 0) reject(new Error('The engine did not answer'));
    }, 500);
    promise.then(resolve, reject).finally(() => clearInterval(timer));
  });
}

/** Fairy-Stockfish, the engine lichess uses for crazyhouse, running in this browser. */
class FairyStockfish implements Bot {
  readonly name = 'Fairy-Stockfish';
  private queue: Promise<unknown> = Promise.resolve();
  private waiting: { prefix: string; resolve: (line: string) => void } | null = null;

  private constructor(private engine: Stockfish) {
    engine.addMessageListener((line) => {
      if (this.waiting && line.startsWith(this.waiting.prefix)) {
        const { resolve } = this.waiting;
        this.waiting = null;
        resolve(line);
      }
    });
  }

  static async load(): Promise<FairyStockfish> {
    if (!window.crossOriginIsolated) throw new Error('This browser does not allow a threaded engine');
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('engine/stockfish.js', document.baseURI).href;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('The engine could not be loaded'));
      document.head.append(script);
    });
    const engine = await window.Stockfish!();
    const bot = new FairyStockfish(engine);
    engine.FS.writeFile('/tandem.ini', VARIANT_INI);
    engine.postMessage('setoption name VariantPath value /tandem.ini');
    engine.postMessage('setoption name UCI_Variant value tandem');
    engine.postMessage('setoption name Use NNUE value false');
    await bot.ask('isready', 'readyok');
    return bot;
  }

  private ask(command: string, prefix: string): Promise<string> {
    const answer = new Promise<string>((resolve) => (this.waiting = { prefix, resolve }));
    this.engine.postMessage(command);
    return answer;
  }

  choose(position: Position, level: BotLevel): Promise<string | null> {
    // There is one engine for all bots, so requests take turns.
    const result = this.queue.then(async () => {
      const moves = candidateMoves(position);
      if (moves.length < 2) return moves[0] ?? null;
      const { skill, movetime } = LEVELS[level];
      this.engine.postMessage(`setoption name Skill Level value ${skill}`);
      this.engine.postMessage(`position fen ${toFen(position)}`);
      const line = await timeout(
        this.ask(`go movetime ${movetime} searchmoves ${moves.join(' ')}`, 'bestmove'),
        movetime + 8000,
      );
      const move = line.split(' ')[1];
      if (!moves.includes(move)) throw new Error(`The engine answered ${line}`);
      return move;
    });
    this.queue = result.catch(() => {});
    return result;
  }
}

class BuiltIn implements Bot {
  readonly name = 'built-in bot';
  private worker = new Worker(new URL('./fallback.worker.ts', import.meta.url), { type: 'module' });
  private pending = new Map<number, (move: string | null) => void>();
  private nextId = 0;

  constructor() {
    this.worker.onmessage = ({ data }) => {
      this.pending.get(data.id)?.(data.move);
      this.pending.delete(data.id);
    };
  }

  choose(position: Position, level: BotLevel): Promise<string | null> {
    const { depth, movetime } = LEVELS[level];
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.worker.postMessage({ id, position, depth, budget: movetime * 2 });
    });
  }
}

/** Fairy-Stockfish where possible, otherwise (or if it ever fails) the built-in player. */
export async function loadBot(): Promise<Bot> {
  let current: Bot;
  try {
    current = await timeout(FairyStockfish.load(), 20_000);
  } catch (error) {
    console.warn('Using the built-in bot:', error);
    return new BuiltIn();
  }
  return {
    get name() {
      return current.name;
    },
    async choose(position, level) {
      try {
        return await current.choose(position, level);
      } catch (error) {
        console.warn('Switching to the built-in bot:', error);
        if (!(current instanceof BuiltIn)) current = new BuiltIn();
        return current.choose(position, level);
      }
    },
  };
}
