import { parseFen } from '../game/rules';
import { DEFAULT_SETTINGS, cleanName, type Settings } from '../net/protocol';
import { savedGame } from '../net/session';
import { BoardView } from './board';
import { h } from './dom';
import { codeFrom, scan } from './qr';
import { settingsForm } from './settings';

const NAME = 'tandem-name';
const SETTINGS = 'tandem-settings';
export const savedName = () => localStorage.getItem(NAME) ?? '';

export interface HomeActions {
  host(name: string, settings: Settings): void;
  resume(): void;
  join(code: string, name: string): void;
}

function nameField(): { el: HTMLElement; read(): string } {
  const input = h('input', { type: 'text', value: savedName(), maxLength: 16, autocomplete: 'nickname', placeholder: 'Player', id: 'name' });
  return {
    el: h('label', { className: 'field' }, 'Your name', input),
    read: () => {
      const name = cleanName(input.value);
      localStorage.setItem(NAME, input.value.trim());
      return name;
    },
  };
}

export function joinScreen(code: string, join: (name: string) => void): HTMLElement {
  const name = nameField();
  return h('main', { className: 'page narrow' },
    h('h1', {}, 'Join the game'),
    h('form', { className: 'stack', onsubmit: (e: Event) => { e.preventDefault(); join(name.read()); } },
      name.el,
      h('button', { className: 'primary' }, `Join ${code}`)));
}

export function homeScreen(actions: HomeActions): HTMLElement {
  let settings: Settings = DEFAULT_SETTINGS;
  try {
    settings = { ...settings, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') };
  } catch { /* keep the defaults */ }

  const name = nameField();
  const left = new BoardView('w');
  const right = new BoardView('b');
  // White has just taken a knight on the left; the teammate has dropped it with check on the right.
  left.update(parseFen('r1bqkb1r/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R[] b KQkq - 0 4'), 'd3c4', false);
  right.update(parseFen('r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1n2/PPP2PPP/R1BQ1RK1[] w - - 0 8'), 'N@f3', false);

  const video = h('video', { muted: true, playsInline: true, hidden: true });
  const note = h('p', { className: 'note', role: 'status' });
  const code = h('input', { type: 'text', maxLength: 6, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'ABC234', id: 'code' });
  let stop: (() => void) | null = null;
  const scanButton = h('button', {
    type: 'button',
    className: 'primary',
    onclick: async () => {
      if (stop) {
        stop();
        stop = null;
        video.hidden = true;
        scanButton.textContent = 'Scan QR code';
        return;
      }
      note.textContent = '';
      video.hidden = false;
      try {
        stop = await scan(video, (found) => actions.join(found, name.read()));
        scanButton.textContent = 'Stop camera';
        if (!video.isConnected) stop();
      } catch {
        video.hidden = true;
        note.textContent = 'The camera is not available. Allow it in your browser, or type the code instead.';
      }
    },
  }, 'Scan QR code');

  const saved = savedGame();
  return h('main', { className: 'page home' },
    h('header', { className: 'hero' },
      h('div', {},
        h('h1', {}, 'Tandem chess'),
        h('p', {}, 'Two boards, two teams. What you capture, your teammate can drop on their board.')),
      h('div', { className: 'pair', 'aria-hidden': 'true' }, left.el, right.el)),
    saved && h('p', { className: 'resume' },
      `Your game ${saved.code} is still here. `,
      h('button', { type: 'button', onclick: actions.resume }, 'Continue it')),
    h('div', { className: 'who' }, name.el),
    h('div', { className: 'columns' },
      h('section', { className: 'stack' },
        h('h2', {}, 'New game'),
        settingsForm(settings, (s) => (settings = s)),
        h('button', {
          type: 'button',
          className: 'primary',
          onclick: () => {
            localStorage.setItem(SETTINGS, JSON.stringify(settings));
            actions.host(name.read(), settings);
          },
        }, 'Create game')),
      h('section', { className: 'stack' },
        h('h2', {}, 'Join a game'),
        video,
        scanButton,
        h('form', {
          className: 'code',
          onsubmit: (e: Event) => {
            e.preventDefault();
            const typed = codeFrom(code.value);
            if (typed) actions.join(typed, name.read());
            else note.textContent = 'The code has six letters or digits. The host sees it below the QR code.';
          },
        }, h('label', { className: 'field' }, 'Or type the code', code), h('button', {}, 'Join')),
        note)),
    h('details', { className: 'rules' },
      h('summary', {}, 'Rules'),
      h('ul', {},
        ...[
          'Each team plays white on one board and black on the other.',
          'A captured piece goes to the capturer’s teammate, who can place it on any empty square instead of moving. Check and checkmate by a placed piece are allowed.',
          'Pawns can be placed on rows 2 to 7 only.',
          'Pawns do not promote. A pawn that reaches the far side leaves the board and counts as captured by the opponent.',
          'Checkmate or running out of time on either board ends the game for the whole team.',
          'A check that a placed piece could block is not mate yet. If you have no such piece, your clock runs while you wait for your teammate to capture one. The same goes when you have no legal move: there is no stalemate, and no draw by repetition.',
          'A team resigns only if both teammates agree. A bot always agrees.',
        ].map((rule) => h('li', {}, rule)))));
}
