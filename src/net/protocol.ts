import type { MatchState, Seat, TimeControl } from '../game/match';

export type BotLevel = 'easy' | 'medium' | 'hard' | 'expert';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard', 'expert'];

export interface Settings {
  humans: number;
  time: TimeControl;
  level: BotLevel;
}

export const DEFAULT_SETTINGS: Settings = {
  humans: 4,
  time: { minutes: 5, increment: 0 },
  level: 'medium',
};

export interface PlayerView {
  id: number;
  name: string;
  connected: boolean;
}

/** What every device is shown. `clocks` are already counted down to the moment of sending. */
export interface RoomView {
  code: string;
  phase: 'lobby' | 'playing';
  settings: Settings;
  players: PlayerView[];
  /** The player id in each seat, or null for a bot (in the lobby: a free seat). */
  seats: (number | null)[];
  /** Seats whose absent player is being replaced by a bot. */
  standIns: boolean[];
  match: Omit<MatchState, 'since'> | null;
  /** Milliseconds until the match starts, while counting down. */
  startsIn: number;
}

export type ToHost =
  | { t: 'hello'; token: string; name: string }
  | { t: 'seat'; seat: Seat }
  | { t: 'move'; move: string; ply: number }
  | { t: 'resign'; agree: boolean }
  | { t: 'ping' };

export type ToPlayer =
  | { t: 'state'; you: number; room: RoomView }
  | { t: 'refused'; reason: 'full' | 'running' | 'replaced' | 'removed' }
  | { t: 'pong' };

export const cleanName = (name: unknown): string =>
  String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
