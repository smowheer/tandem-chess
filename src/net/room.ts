import {
  SEATS, abort, boardOf, checkTime, clocksAt, newMatch, partnerOf, play, playOn, resign, seatToMove,
  type MatchState, type Seat,
} from '../game/match';
import { cleanName, type RoomView, type Settings, type ToHost, type ToPlayer } from './protocol';

const COUNTDOWN_MS = 4000;
/** A pause between two calls longer than this means the host's device was asleep. */
const SLEEP_MS = 5000;
const SILENCE_MS = 12_000;

export type Send = (message: ToPlayer) => void;

interface Player {
  id: number;
  token: string;
  name: string;
  send: Send | null;
  heardAt: number;
}

export interface Snapshot {
  code: string;
  savedAt: number;
  settings: Settings;
  players: { id: number; token: string; name: string }[];
  seats: (number | null)[];
  standIns: boolean[];
  match: MatchState | null;
}

/**
 * The host's authoritative copy of a game: who is in it, where they sit, and the match itself.
 * It knows nothing about the network; each player is just a `send` function.
 */
export class Room {
  players: Player[] = [];
  seats: (number | null)[] = [null, null, null, null];
  standIns = [false, false, false, false];
  match: MatchState | null = null;
  onChange: () => void = () => {};
  private lastSeen: number;

  constructor(
    readonly code: string,
    public settings: Settings,
    private clock: () => number = Date.now,
  ) {
    this.lastSeen = clock();
  }

  /** The current time. Time during which the host's device slept is not charged to anyone. */
  private now(): number {
    const now = this.clock();
    const gap = now - this.lastSeen;
    if (gap > SLEEP_MS && this.match) {
      this.match.since = [this.match.since[0] + gap, this.match.since[1] + gap];
    }
    if (gap > SLEEP_MS) for (const p of this.players) p.heardAt += gap;
    this.lastSeen = now;
    return now;
  }

  join(token: string, name: string, send: Send): Player | null {
    const now = this.now();
    let player = this.players.find((p) => p.token === token);
    if (player) {
      if (player.send && player.send !== send) player.send({ t: 'refused', reason: 'replaced' });
    } else {
      if (this.match || this.players.length >= this.settings.humans) {
        send({ t: 'refused', reason: this.match ? 'running' : 'full' });
        return null;
      }
      const id = Math.max(0, ...this.players.map((p) => p.id)) + 1;
      player = { id, token, name: '', send, heardAt: now };
      this.players.push(player);
      // Suggest the seat next to the host first, so that two people start as a team.
      const seat = ([0, 3, 1, 2] as Seat[]).find((s) => this.seats[s] === null)!;
      this.seats[seat] = id;
    }
    player.name = cleanName(name);
    player.send = send;
    player.heardAt = now;
    const seat = this.seats.indexOf(player.id);
    if (seat >= 0) this.standIns[seat] = false;
    this.changed();
    return player;
  }

  leave(player: Player, send: Send): void {
    if (player.send !== send) return;
    player.send = null;
    this.changed();
  }

  /** Frees a place in the lobby. */
  remove(id: number): void {
    if (this.match) return;
    this.players.find((p) => p.id === id)?.send?.({ t: 'refused', reason: 'removed' });
    this.players = this.players.filter((p) => p.id !== id);
    this.seats = this.seats.map((s) => (s === id ? null : s));
    this.changed();
  }

  handle(player: Player, message: ToHost): void {
    player.heardAt = this.now();
    if (message.t === 'ping') player.send?.({ t: 'pong' });
    else if (message.t === 'seat') this.takeSeat(player.id, message.seat);
    else if (message.t === 'resign') {
      const seat = this.seats.indexOf(player.id) as Seat;
      if (seat >= 0 && this.match) this.resign(seat, message.agree);
    } else if (message.t === 'move') {
      const seat = this.seats.indexOf(player.id) as Seat;
      if (seat >= 0 && !this.standIns[seat]) this.move(seat, message.move, message.ply);
      // Accepted or not, the player's board must show what really happened.
      else this.sendTo(player);
    }
  }

  takeSeat(id: number, seat: Seat): void {
    if (this.match || !SEATS.includes(seat) || this.seats[seat] !== null) return;
    this.seats = this.seats.map((s) => (s === id ? null : s));
    this.seats[seat] = id;
    this.changed();
  }

  configure(settings: Settings): void {
    if (this.match) return;
    this.settings = { ...settings, humans: Math.max(settings.humans, this.players.length) };
    this.changed();
  }

  start(): void {
    if (this.match && !this.match.result) return;
    this.standIns = [false, false, false, false];
    this.match = newMatch(this.settings.time, this.now() + COUNTDOWN_MS);
    this.changed();
  }

  toLobby(): void {
    this.match = null;
    this.standIns = [false, false, false, false];
    this.changed();
  }

  stop(): void {
    if (!this.match) return;
    abort(this.match, this.now());
    this.changed();
  }

  private resign(seat: Seat, agree: boolean): void {
    const match = this.match!;
    if (!agree) playOn(match, seat);
    else {
      resign(match, seat, this.now());
      // A bot goes along with its teammate, and never offers to resign itself.
      if (this.isBot(partnerOf(seat))) resign(match, partnerOf(seat), this.now());
    }
    this.changed();
  }

  setStandIn(seat: Seat, on: boolean): void {
    this.standIns[seat] = on;
    const { match } = this;
    if (on && match?.resigning.includes(partnerOf(seat))) resign(match, seat, this.now());
    this.changed();
  }

  isBot(seat: Seat): boolean {
    return this.seats[seat] === null || this.standIns[seat];
  }

  move(seat: Seat, move: string, ply: number): boolean {
    const { match } = this;
    if (!match) return false;
    const ok = match.boards[boardOf(seat)].ply === ply && play(match, seat, move, this.now());
    this.changed();
    return ok;
  }

  /** Call a few times a second: watches the clocks and spots players who went silent. */
  tick(): void {
    const now = this.now();
    let changed = this.match ? checkTime(this.match, now) : false;
    for (const player of this.players) {
      if (player.send && player.id !== 1 && now - player.heardAt > SILENCE_MS) {
        player.send = null;
        changed = true;
      }
    }
    if (changed) this.changed();
  }

  /** The bot seats that are to move, with what identifies the position they face. */
  botTurns(): { seat: Seat; ply: number }[] {
    const { match } = this;
    if (!match || match.result) return [];
    return ([0, 1] as const)
      .map((board) => ({ seat: seatToMove(match, board), ply: match.boards[board].ply }))
      .filter(({ seat }) => this.isBot(seat));
  }

  startsIn(): number {
    return this.match && !this.match.result ? Math.max(0, Math.min(...this.match.since) - this.clock()) : 0;
  }

  view(): RoomView {
    const { match } = this;
    return {
      code: this.code,
      phase: match ? 'playing' : 'lobby',
      settings: this.settings,
      players: this.players.map((p) => ({ id: p.id, name: p.name, connected: p.send !== null })),
      seats: this.seats,
      standIns: this.standIns,
      match: match && {
        boards: match.boards,
        clocks: clocksAt(match, this.clock()),
        increment: match.increment,
        resigning: match.resigning,
        result: match.result,
      },
      startsIn: this.startsIn(),
    };
  }

  private sendTo(player: Player, room = this.view()): void {
    player.send?.({ t: 'state', you: player.id, room });
  }

  private changed(): void {
    const room = this.view();
    for (const player of this.players) this.sendTo(player, room);
    this.onChange();
  }

  snapshot(): Snapshot {
    const now = this.clock();
    return structuredClone({
      code: this.code,
      savedAt: now,
      settings: this.settings,
      players: this.players.map(({ id, token, name }) => ({ id, token, name })),
      seats: this.seats,
      standIns: this.standIns,
      // Store the time left right now, so that a reload does not cost anyone time.
      match: this.match && { ...this.match, clocks: clocksAt(this.match, now), since: [now, now] },
    });
  }

  static restore(saved: Snapshot, clock: () => number = Date.now): Room {
    const room = new Room(saved.code, saved.settings, clock);
    const now = clock();
    room.players = saved.players.map((p) => ({ ...p, send: null, heardAt: now }));
    room.seats = saved.seats;
    room.standIns = saved.standIns;
    room.match = saved.match && { ...saved.match, since: [now + COUNTDOWN_MS, now + COUNTDOWN_MS] };
    return room;
  }
}
