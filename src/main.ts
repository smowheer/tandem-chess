import '@fontsource-variable/bricolage-grotesque';
import './ui/pieces.css';
import './ui/style.css';
import type { Settings } from './net/protocol';
import { HostSession, PlayerSession, savedGame, type Session } from './net/session';
import type { Snapshot } from './net/room';
import { h } from './ui/dom';
import { gameScreen } from './ui/game';
import { homeScreen, joinScreen, savedName } from './ui/home';
import { lobbyScreen } from './ui/lobby';

interface Screen {
  el: HTMLElement;
  update?(): void;
  destroy?(): void;
}

const app = document.getElementById('app')!;
let session: Session | null = null;
let screen: (Screen & { key: string }) | null = null;

function show(key: string, create: () => Screen): void {
  if (screen?.key !== key) {
    screen?.destroy?.();
    screen = { ...create(), key };
    app.replaceChildren(screen.el);
    scrollTo(0, 0);
  }
  screen.update?.();
}

const MESSAGES: Record<Exclude<Session['status'], 'online'>, string> = {
  connecting: 'Connecting to the host…',
  offline: 'No connection to the host yet. Trying again…',
  missing: 'This game was not found. Is the host’s page still open? Trying again…',
  full: 'This game is already full.',
  running: 'This game has already started.',
  replaced: 'You are playing in another tab or window.',
  removed: 'The host removed you from this game.',
};

function render(): void {
  if (!session) return;
  const { room, status } = session;
  const over = status === 'full' || status === 'running' || status === 'replaced' || status === 'removed';
  if (!room || over) {
    const text = MESSAGES[status as keyof typeof MESSAGES] ?? '';
    show(`message ${text}`, () => ({
      el: h('main', { className: 'page narrow' }, h('h1', {}, text), h('button', { type: 'button', onclick: leave }, 'Back to start')),
    }));
  } else if (room.phase === 'lobby') show('lobby', () => lobbyScreen(session!, leave));
  // The seat is part of the key because the boards are laid out around the player.
  else show(`game ${room.seats.indexOf(session.you)}`, () => gameScreen(session!, leave));
}

function open(next: Session, hash: string): void {
  session = next;
  history.replaceState(null, '', hash);
  next.onChange = render;
  render();
  void keepAwake();
}

function host(name: string, settings: Settings, saved?: Snapshot): void {
  const next = new HostSession(name, settings, saved);
  open(next, `#h=${next.game.code}`);
}

function join(code: string, name: string): void {
  sessionStorage.setItem('tandem-joined', code);
  open(new PlayerSession(code, name), `#j=${code}`);
}

function leave(): void {
  session?.close();
  session = null;
  sessionStorage.removeItem('tandem-joined');
  history.replaceState(null, '', location.pathname + location.search);
  home();
}

function home(): void {
  screen?.destroy?.();
  screen = null;
  show('home', () => ({
    el: homeScreen({
      host,
      resume: () => {
        const saved = savedGame();
        if (saved) host(savedName(), saved.settings, saved);
      },
      join,
    }),
  }));
}

/** The host's page runs the game, so its screen must not switch off (nor should a player's). */
async function keepAwake(): Promise<void> {
  if (!session || document.hidden) return;
  await navigator.wakeLock?.request('screen').catch(() => {});
}
document.addEventListener('visibilitychange', keepAwake);

function route(): void {
  const [, kind, code] = /^#([hj])=([a-z0-9]+)$/i.exec(location.hash) ?? [];
  const saved = savedGame();
  if (kind === 'h' && saved?.code === code) host(savedName(), saved.settings, saved);
  else if (kind === 'j' && sessionStorage.getItem('tandem-joined') === code) join(code, savedName());
  else if (kind === 'j') show('join', () => ({ el: joinScreen(code.toUpperCase(), (name) => join(code.toUpperCase(), name)) }));
  else home();
}

addEventListener('hashchange', () => {
  session?.close();
  session = null;
  screen?.destroy?.();
  screen = null;
  route();
});
route();
