import { Peer, type DataConnection, type PeerOptions } from 'peerjs';
import { loadBot, type Bot } from '../bot/engine';
import { boardOf, clocksAt, type Seat } from '../game/match';
import { legalMoves } from '../game/rules';
import type { RoomView, Settings, ToHost, ToPlayer } from './protocol';
import { Room, type Snapshot } from './room';

/** What the user interface sees, whether this device hosts the game or joined it. */
export interface Session {
  readonly isHost: boolean;
  room: RoomView | null;
  you: number;
  /** When `room` arrived, on this device's own steady clock. */
  receivedAt: number;
  status: 'connecting' | 'online' | 'offline' | 'full' | 'running' | 'replaced' | 'removed' | 'missing';
  botName: string | null;
  onChange: () => void;
  send(message: ToHost): void;
  close(): void;
}

const peerId = (code: string) => `tandem-chess-${code.toLowerCase()}`;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');

/** `?peer=host:port` uses your own PeerServer instead of the free public one. */
export function peerOptions(): PeerOptions {
  const own = new URLSearchParams(location.search).get('peer');
  if (!own) return {};
  const [host, port = '443'] = own.split(':');
  return { host, port: Number(port), path: '/', secure: location.protocol === 'https:' };
}

export function joinUrl(code: string): string {
  return `${location.origin}${location.pathname}${location.search}#j=${code}`;
}

function deviceToken(): string {
  const saved = localStorage.getItem('tandem-token');
  if (saved) return saved;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('tandem-token', token);
  return token;
}

const SNAPSHOT = 'tandem-host';
export function savedGame(): Snapshot | null {
  try {
    const saved: Snapshot = JSON.parse(localStorage.getItem(SNAPSHOT) ?? 'null');
    return saved && Date.now() - saved.savedAt < 60 * 60_000 ? saved : null;
  } catch {
    return null;
  }
}

export class HostSession implements Session {
  readonly isHost = true;
  room: RoomView | null = null;
  you = 0;
  receivedAt = 0;
  status: Session['status'] = 'connecting';
  botName: string | null = null;
  onChange = () => {};
  readonly game: Room;
  private peer: Peer | null = null;
  private bot: Promise<Bot> | null = null;
  /** Positions a bot is working on in the match `thinkingIn`. */
  private thinking = new Set<string>();
  private thinkingIn: unknown = null;
  private ticker: number;
  private closed = false;
  private me: NonNullable<ReturnType<Room['join']>>;

  constructor(name: string, settings: Settings, saved?: Snapshot) {
    this.game = saved ? Room.restore(saved) : new Room(newCode(), settings);
    this.game.onChange = () => this.changed();
    this.me = this.game.join(deviceToken(), name, (message) => {
      if (message.t !== 'state') return;
      this.room = message.room;
      this.you = message.you;
      this.receivedAt = performance.now();
    })!;
    this.ticker = window.setInterval(() => this.game.tick(), 200);
    this.openPeer();
    this.changed();
  }

  private openPeer(): void {
    if (this.closed) return;
    const peer = new Peer(peerId(this.game.code), peerOptions());
    this.peer = peer;
    peer.on('open', () => {
      this.status = 'online';
      this.onChange();
    });
    peer.on('connection', (connection) => this.accept(connection));
    peer.on('disconnected', () => {
      // Only the meeting point is gone. Players who are already connected stay connected.
      this.status = 'offline';
      this.onChange();
      setTimeout(() => !this.closed && !peer.destroyed && peer.reconnect(), 2000);
    });
    peer.on('error', (error) => {
      console.warn('Connection service:', error.type);
      // After a reload the service may hold the old registration for a moment.
      if (peer.destroyed) setTimeout(() => this.openPeer(), 2000);
    });
  }

  private accept(connection: DataConnection): void {
    const send = (message: ToPlayer) => {
      if (connection.open) void connection.send(message);
    };
    let player: ReturnType<Room['join']> = null;
    connection.on('data', (data) => {
      const message = data as ToHost;
      if (!message || typeof message !== 'object') return;
      if (message.t === 'hello') {
        if (!player && typeof message.token === 'string') player = this.game.join(message.token, message.name, send);
      } else if (player && player.send === send) this.game.handle(player, message);
      else if (player && player.send === null) {
        // Written off as silent, but alive after all.
        player = this.game.join(player.token, player.name, send);
      }
    });
    const gone = () => player && this.game.leave(player, send);
    connection.on('close', gone);
    connection.on('error', gone);
  }

  private changed(): void {
    try {
      localStorage.setItem(SNAPSHOT, JSON.stringify(this.game.snapshot()));
    } catch {
      // Without storage the game still works; it just does not survive a reload.
    }
    if (this.game.seats.includes(null)) void this.wakeBot();
    for (const turn of this.game.botTurns()) void this.botMove(turn);
    this.onChange();
  }

  private wakeBot(): Promise<Bot> {
    this.bot ??= loadBot().then((bot) => {
      this.botName = bot.name;
      this.onChange();
      return bot;
    });
    return this.bot;
  }

  private async botMove({ seat, ply }: { seat: Seat; ply: number }): Promise<void> {
    const { match } = this.game;
    if (!match) return;
    if (this.thinkingIn !== match) {
      this.thinkingIn = match;
      this.thinking = new Set();
    }
    const { thinking } = this;
    const board = match.boards[boardOf(seat)];
    const busy = `${seat}/${ply}`;
    if (thinking.has(busy)) return;
    // A stuck bot waits; when its teammate sends a piece, this runs again.
    if (!legalMoves(board.position).length) return;
    thinking.add(busy);
    try {
      const wait = this.game.startsIn();
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      const left = clocksAt(match, Date.now())[seat];
      // Spread the thinking over the match, like a person would, but hurry when time runs out.
      const pace = Math.min(5000, (left / 50) * (0.4 + Math.random() * 0.8));
      const bot = await this.wakeBot();
      const pause = new Promise((resolve) => setTimeout(resolve, pace));
      const move = await bot.choose(board.position, this.game.settings.level);
      this.botName = bot.name;
      await pause;
      const current = this.game.match === match && !this.closed && this.game.isBot(seat);
      thinking.delete(busy);
      if (move && current) this.game.move(seat, move, ply);
    } catch (error) {
      console.error('Bot move failed:', error);
    } finally {
      thinking.delete(busy);
    }
  }

  send(message: ToHost): void {
    this.game.handle(this.me, message);
  }

  close(): void {
    this.closed = true;
    clearInterval(this.ticker);
    this.peer?.destroy();
    localStorage.removeItem(SNAPSHOT);
  }
}

export class PlayerSession implements Session {
  readonly isHost = false;
  room: RoomView | null = null;
  you = 0;
  receivedAt = 0;
  status: Session['status'] = 'connecting';
  botName = null;
  onChange = () => {};
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private heardAt = performance.now();
  private failed = false;
  /** The last move sent. If the line breaks before the host answers, it is sent again. */
  private unanswered: ToHost | null = null;
  private greeting = false;
  private ticker: number;
  private stopped = false;

  constructor(readonly code: string, private name: string) {
    this.connect();
    this.ticker = window.setInterval(() => this.check(), 2000);
    document.addEventListener('visibilitychange', this.check);
  }

  private connect(): void {
    this.heardAt = performance.now();
    this.failed = false;
    this.peer?.destroy();
    const peer = new Peer(peerOptions());
    this.peer = peer;
    peer.on('open', () => {
      const connection = peer.connect(peerId(this.code), { reliable: true, serialization: 'json' });
      this.connection = connection;
      connection.on('open', () => {
        this.greeting = true;
        void connection.send({ t: 'hello', token: deviceToken(), name: this.name });
      });
      connection.on('data', (data) => peer === this.peer && this.receive(data as ToPlayer));
      connection.on('close', () => peer === this.peer && this.lost('offline'));
    });
    peer.on('error', (error) => {
      if (peer !== this.peer) return;
      console.warn('Connection service:', error.type);
      this.lost(error.type === 'peer-unavailable' && !this.room ? 'missing' : 'offline');
    });
  }

  private lost(status: 'offline' | 'missing'): void {
    if (this.stopped) return;
    this.connection = null;
    this.failed = true;
    this.status = status;
    this.onChange();
  }

  /** Keeps the line alive and dials again when it went dead, e.g. after the phone was locked. */
  private check = (): void => {
    if (this.stopped) return;
    const silence = performance.now() - this.heardAt;
    if (this.connection?.open && silence < 8000) void this.connection.send({ t: 'ping' });
    else if (!document.hidden && silence > (this.failed ? 3000 : 10_000)) {
      if (this.room) this.lost('offline');
      this.connect();
    }
  };

  private receive(message: ToPlayer): void {
    this.heardAt = performance.now();
    if (message.t === 'state') {
      this.status = 'online';
      this.room = message.room;
      this.you = message.you;
      this.receivedAt = performance.now();
      if (this.greeting && this.unanswered) this.send(this.unanswered);
      else this.unanswered = null;
      this.greeting = false;
      this.onChange();
    } else if (message.t === 'refused') {
      this.status = message.reason;
      this.close();
      this.onChange();
    }
  }

  send(message: ToHost): void {
    if (message.t === 'move') this.unanswered = message;
    if (this.connection?.open) void this.connection.send(message);
  }

  close(): void {
    this.stopped = true;
    clearInterval(this.ticker);
    document.removeEventListener('visibilitychange', this.check);
    // Let a last message go out before hanging up.
    setTimeout(() => this.peer?.destroy(), 200);
  }
}
