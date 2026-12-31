import { SEATS, boardOf, seatColor, teamOf, type Seat } from '../game/match';
import { HostSession, joinUrl, type Session } from '../net/session';
import { h } from './dom';
import { qrCode } from './qr';
import { settingsForm } from './settings';

export function lobbyScreen(session: Session, leave: () => void): { el: HTMLElement; update(): void } {
  const el = h('main', { className: 'page lobby' });
  let qr: HTMLElement | null = null;

  const update = () => {
    const room = session.room!;
    const { humans, time, level } = room.settings;
    const missing = humans - room.players.length;
    const host = session instanceof HostSession ? session.game : null;
    const url = joinUrl(room.code);

    const seat = (s: Seat) => {
      const player = room.players.find((p) => p.id === room.seats[s]);
      const mine = player?.id === session.you;
      const place = `Board ${'AB'[boardOf(s)]}, ${seatColor(s) === 'w' ? 'white' : 'black'}`;
      return h('div', { className: `seat${mine ? ' mine' : ''}` },
        h('button', {
          type: 'button',
          disabled: player !== undefined,
          'aria-label': `${place}: ${player ? player.name : 'free, sit here'}`,
          onclick: () => session.send({ t: 'seat', seat: s }),
        },
        h('span', { className: `piece ${seatColor(s)}k` }),
        h('span', {},
          h('strong', {}, player ? player.name + (mine ? ' (you)' : '') : 'Sit here'),
          h('small', {}, player && !player.connected ? 'Not connected' : place))),
        host && player && !mine && h('button', {
          type: 'button', className: 'quiet', 'aria-label': `Remove ${player.name}`, onclick: () => host.remove(player.id),
        }, 'Remove'));
    };
    const team = (n: 0 | 1) => h('section', { className: `team team${n}` },
      h('h2', {}, n ? 'Blue team' : 'Orange team'),
      ...SEATS.filter((s) => teamOf(s) === n).map(seat));

    const bots = 4 - room.players.length;
    const invite = host && humans > 1 && h('section', { className: 'invite' },
      (qr ??= qrCode(url)),
      h('p', { className: 'gamecode' }, room.code),
      h('p', { className: 'note' }, 'Scan this with a phone camera, or with “Scan QR code” on this website.'),
      h('button', {
        type: 'button',
        onclick: async (e: Event) => {
          const button = e.currentTarget as HTMLButtonElement;
          try {
            if (navigator.share) await navigator.share({ title: 'Tandem chess', url });
            else {
              await navigator.clipboard.writeText(url);
              button.textContent = 'Link copied';
            }
          } catch { /* the person closed the share sheet */ }
        },
      }, 'Share link'),
      session.status !== 'online' && h('p', { className: 'warning', role: 'status' },
        session.status === 'connecting' ? 'Opening the game for others…' : 'New players cannot join right now. Trying again…'));

    const open = el.querySelector('details')?.open ?? false;
    el.classList.toggle('inviting', Boolean(invite));
    el.replaceChildren(
      h('header', {},
        h('h1', {}, missing > 0 ? `Waiting for ${missing} more` : 'Everyone is here'),
        h('p', {}, 'Tap a free seat to change places. Teammates play different colours on different boards.')),
      ...[invite].filter((x): x is HTMLElement => Boolean(x)),
      h('div', { className: 'teams' }, team(0), team(1)),
      h('footer', { className: 'stack' },
        host
          ? h('button', { type: 'button', className: 'primary', onclick: () => host.start() },
            bots === 0 ? 'Start game' : `Start with ${bots} bot${bots > 1 ? 's' : ''}`)
          : h('p', { role: 'status' }, 'The host starts the game.'),
        host
          ? h('details', { open }, h('summary', {}, 'Settings'),
            settingsForm(room.settings, (s) => host.configure(s), room.players.length),
            session.botName && h('p', { className: 'note' }, `Bots are played by ${session.botName}.`))
          : h('p', { className: 'note' },
            `${time.minutes} minutes per player${time.increment ? ` plus ${time.increment} seconds per move` : ''}, bot strength: ${level}`),
        host && humans > 1 && h('p', { className: 'note' }, 'Keep this page open and the screen on: the game runs on this device.'),
        h('button', { type: 'button', className: 'quiet', onclick: leave }, 'Leave')));
  };
  return { el, update };
}
