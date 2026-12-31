import {
  boardOf, partnerOf, seatAt, seatColor, teamOf, type Result, type Seat,
} from '../game/match';
import { DROP_TYPES, inCheck, legalMoves, other, pieceOf, type DropType, type Hand, type Position } from '../game/rules';
import type { RoomView } from '../net/protocol';
import { HostSession, type Session } from '../net/session';
import { BoardView, pieceClass, pieceName } from './board';
import { h } from './dom';

function formatClock(ms: number): string {
  if (ms < 20_000) return (Math.ceil(ms / 100) / 10).toFixed(1);
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Name, clock and pieces in hand of one player. */
class Strip {
  readonly el: HTMLElement;
  private name = h('span', { className: 'name' });
  private clock = h('span', { className: 'clock', role: 'timer' });
  private slots = {} as Record<DropType, HTMLElement>;
  private hand: Hand | null = null;

  constructor(readonly seat: Seat, pick?: (type: DropType, e?: PointerEvent) => void) {
    const hand = h('div', { className: 'hand' });
    for (const type of DROP_TYPES) {
      const piece = pieceOf(seatColor(seat), type);
      const slot = pick
        ? h('button', {
          type: 'button',
          onpointerdown: (e: PointerEvent) => e.button === 0 && pick(type, e),
          onclick: (e: MouseEvent) => e.detail === 0 && pick(type),
        })
        : h('span');
      slot.className = 'slot';
      slot.append(h('span', { className: pieceClass(piece) }), h('b'));
      this.slots[type] = slot;
      hand.append(slot);
    }
    this.el = h('div', { className: `strip team${teamOf(seat)}` }, this.name, this.clock, hand);
  }

  update(room: RoomView, you: number): void {
    const player = room.players.find((p) => p.id === room.seats[this.seat]);
    const standIn = room.standIns[this.seat];
    this.name.textContent = !player ? 'Bot'
      : player.name + (player.id === you ? ' (you)' : standIn ? ' (bot)' : player.connected ? '' : ' (offline)');
    const hand = room.match!.boards[boardOf(this.seat)].position.hands[seatColor(this.seat)];
    for (const type of DROP_TYPES) {
      const slot = this.slots[type];
      const count = hand[type];
      slot.classList.toggle('empty', count === 0);
      slot.querySelector('b')!.textContent = count > 1 ? String(count) : '';
      if (slot instanceof HTMLButtonElement) {
        slot.disabled = count === 0;
        slot.setAttribute('aria-label', `Place a ${pieceName(pieceOf(seatColor(this.seat), type))}, ${count} in hand`);
      }
      if (this.hand && count > this.hand[type]) {
        slot.classList.remove('arrived');
        void slot.offsetWidth; // restart the animation
        slot.classList.add('arrived');
      }
    }
    this.hand = { ...hand };
  }

  select(type: DropType | null): void {
    for (const t of DROP_TYPES) this.slots[t].classList.toggle('selected', t === type);
  }

  tick(ms: number, running: boolean): void {
    const text = formatClock(ms);
    if (this.clock.textContent !== text) this.clock.textContent = text;
    this.clock.classList.toggle('running', running);
    this.clock.classList.toggle('low', ms < 20_000);
  }
}

function describe(result: Result, room: RoomView, me: Seat): { title: string; detail: string } {
  const who = (seat: Seat | null) => {
    if (seat === me) return 'You';
    const player = room.players.find((p) => p.id === room.seats[seat!]);
    return player ? player.name : `The bot on board ${'AB'[boardOf(seat!)]}`;
  };
  const was = result.seat === me ? 'were' : 'was';
  const detail = {
    checkmate: () => `${who(result.seat)} ${was} checkmated.`,
    time: () => `${who(result.seat)} ran out of time.`,
    resigned: () => (teamOf(result.seat!) === teamOf(me) ? 'You resigned together.' : 'The other team resigned.'),
    aborted: () => 'The host ended the game.',
  }[result.reason]();
  const title = result.reason === 'aborted' ? 'Game ended'
    : result.winner === teamOf(me) ? 'Your team wins' : 'Your team loses';
  return { title, detail };
}

export function gameScreen(session: Session, leave: () => void): { el: HTMLElement; update(): void; destroy(): void } {
  const me = Math.max(0, session.room!.seats.indexOf(session.you)) as Seat;
  const color = seatColor(me);
  const partner = partnerOf(me);
  const mine = boardOf(me);

  /** The move just made here, shown until the host confirms it. */
  let pending: { ply: number; until: number } | null = null;
  const board = new BoardView(color, color, (move) => {
    const { ply } = session.room!.match!.boards[mine];
    pending = { ply, until: performance.now() + 3000 };
    session.send({ t: 'move', move, ply });
    update();
  });
  const partnerBoard = new BoardView(seatColor(partner));
  const myStrip = new Strip(me, (type, e) => board.pick(type, e));
  const strips = [
    new Strip(seatAt(mine, other(color))),
    myStrip,
    new Strip(seatAt(1 - mine, other(seatColor(partner)))),
    new Strip(partner),
  ];
  board.onSelect = (type) => myStrip.select(type);

  const status = h('p', { className: 'status', role: 'status' });
  const notice = h('div', { className: 'notice' });
  const countdown = h('div', { className: 'countdown', hidden: true });
  const outcome = h('div', { className: 'outcome', role: 'alertdialog', 'aria-label': 'Result', hidden: true });
  const menu = h('div', { className: 'menu' });
  const host = session instanceof HostSession ? session.game : null;
  /** Needs two taps, so that a slip of the finger does not end the game. */
  const twoTaps = (label: string, act: () => void) => {
    let sure = false;
    const reset = () => {
      sure = false;
      button.textContent = label;
    };
    const button = h('button', {
      type: 'button',
      className: 'quiet',
      onclick: () => {
        if (sure) {
          reset();
          return act();
        }
        sure = true;
        button.textContent = 'Sure?';
        setTimeout(reset, 3000);
      },
    }, label);
    return button;
  };
  const resignButton = twoTaps('Resign', () => session.send({ t: 'resign', agree: true }));
  menu.append(resignButton, host ? twoTaps('End game', () => host.stop()) : twoTaps('Leave', leave));

  const el = h('main', { className: 'game' },
    h('div', { className: 'bar' }, status, menu),
    notice,
    h('section', { className: 'main', 'aria-label': 'Your board' }, strips[0].el, h('div', { className: 'frame' }, board.el, countdown), strips[1].el),
    h('section', { className: 'side', 'aria-label': 'Your teammate’s board' }, partnerBoard.el, strips[2].el, strips[3].el),
    outcome);

  let shownResult: Result['reason'] | null = null;
  const update = () => {
    const room = session.room!;
    const match = room.match!;
    const boards = match.boards;
    const connected = session.isHost || session.status === 'online';
    const live = !match.result;
    if (pending && (boards[mine].ply !== pending.ply || match.result || (connected && performance.now() > pending.until))) pending = null;
    if (!pending) board.update(boards[mine].position, boards[mine].lastMove, live && connected && startsIn() === 0);
    partnerBoard.update(boards[1 - mine].position, boards[1 - mine].lastMove, false);
    for (const strip of strips) strip.update(room, session.you);

    const { position } = boards[mine];
    const myTurn = live && connected && !pending && position.turn === color;
    const theirs = boards[1 - mine].position;
    const stuck = (p: Position) => legalMoves(p).length === 0;
    status.textContent = !live || !connected ? ''
      : myTurn && stuck(position) ? `${inCheck(position) ? 'Check!' : 'No move.'} Wait for a piece`
        : theirs.turn === seatColor(partner) && stuck(theirs) ? 'Teammate needs a piece!'
          : myTurn ? (inCheck(position) ? 'Check! Your move' : 'Your move') : 'Opponent’s move';
    status.classList.toggle('mine', myTurn);

    notice.replaceChildren();
    if (!session.isHost && session.status === 'offline') {
      notice.append(h('p', {}, 'Connection to the host lost. Reconnecting…'));
    }
    const offer = match.resigning[teamOf(me)];
    resignButton.hidden = offer !== null;
    if (live && offer !== null) {
      const answer = (agree: boolean) => () => session.send({ t: 'resign', agree });
      notice.append(offer === me
        ? h('p', {}, 'You offered to resign. Your teammate has to agree. ', h('button', { type: 'button', onclick: answer(false) }, 'Play on'))
        : h('p', {}, 'Your teammate wants to resign. ',
          h('button', { type: 'button', onclick: answer(true) }, 'Resign'), ' ',
          h('button', { type: 'button', onclick: answer(false) }, 'Play on')));
    }
    if (host && live) {
      for (const seat of [0, 1, 2, 3] as Seat[]) {
        const player = room.players.find((p) => p.id === room.seats[seat]);
        if (!player || player.connected || room.standIns[seat]) continue;
        notice.append(h('p', {}, `${player.name} lost the connection. `,
          h('button', { type: 'button', onclick: () => host.setStandIn(seat, true) }, 'Let a bot play')));
      }
    }

    menu.hidden = Boolean(match.result);
    if (match.result && shownResult !== match.result.reason) {
      const { title, detail } = describe(match.result, room, me);
      outcome.replaceChildren(
        h('div', {}, h('h2', {}, title), h('p', {}, detail)),
        h('div', { className: 'actions' },
          ...(host
            ? [h('button', { type: 'button', className: 'primary', onclick: () => host.start() }, 'Play again'),
              h('button', { type: 'button', onclick: () => host.toLobby() }, 'Change seats')]
            : [h('p', {}, 'The host can start another game.')]),
          h('button', { type: 'button', className: 'quiet', onclick: leave }, 'Leave')));
    }
    shownResult = match.result?.reason ?? null;
    outcome.hidden = !match.result;
    tick();
  };

  const startsIn = () => Math.max(0, session.room!.startsIn - (performance.now() - session.receivedAt));
  let wasWaiting = false;
  const tick = () => {
    const room = session.room;
    if (!room?.match) return;
    const elapsed = performance.now() - session.receivedAt;
    const wait = startsIn();
    countdown.hidden = wait === 0 || Boolean(room.match.result);
    if (wait > 0) countdown.textContent = String(Math.ceil(wait / 1000));
    const expired = pending && performance.now() > pending.until && (session.isHost || session.status === 'online');
    if (expired || (wasWaiting && wait === 0)) {
      wasWaiting = false;
      return update();
    }
    wasWaiting = wait > 0;
    for (const strip of strips) {
      const { position } = room.match.boards[boardOf(strip.seat)];
      const running = !room.match.result && wait === 0 && position.turn === seatColor(strip.seat);
      strip.tick(Math.max(0, room.match.clocks[strip.seat] - (running ? elapsed - room.startsIn : 0)), running);
    }
  };
  const timer = setInterval(tick, 100);
  return { el, update, destroy: () => clearInterval(timer) };
}
