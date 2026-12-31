import {
  applyMove, colorOf, inCheck, legalMoves, pieceOf, squareIndex, squareName, typeOf,
  type Color, type DropType, type Position,
} from '../game/rules';
import { h } from './dom';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const pieceClass = (piece: string) => `piece ${colorOf(piece)}${typeOf(piece)}`;
export const pieceName = (piece: string) => `${colorOf(piece) === 'w' ? 'white' : 'black'} ${NAMES[typeOf(piece)]}`;

/** A square name ("e2") for a piece on the board, or "Q@" for one in hand. */
type Source = string;

export class BoardView {
  readonly el: HTMLElement;
  private squares: HTMLElement[] = [];
  private pieces = new Map<number, HTMLElement>();
  private layer = h('div', { className: 'pieces' });
  private position: Position | null = null;
  private lastMove: string | null = null;
  private moves: string[] = [];
  private selected: Source | null = null;
  /** Called when the piece picked from the hand changes. */
  onSelect: (drop: DropType | null) => void = () => {};

  constructor(private bottom: Color, private color: Color | null = null, private onMove: (move: string) => void = () => {}) {
    const grid = h('div', { className: 'squares' });
    for (let i = 0; i < 64; i++) {
      const sq = this.place(i);
      const tone = ((sq & 7) + (sq >> 3)) % 2 ? 'light' : 'dark';
      const square = color
        ? h('button', { type: 'button', className: `square ${tone}`, onclick: (e: MouseEvent) => e.detail === 0 && this.tap(sq) })
        : h('div', { className: `square ${tone}` });
      if (color && i >= 56) square.dataset.file = 'abcdefgh'[sq & 7];
      if (color && i % 8 === 0) square.dataset.rank = String((sq >> 3) + 1);
      this.squares[sq] = square;
      grid.append(square);
    }
    this.el = h('div', { className: `board${color ? ' playable' : ''}` }, grid, this.layer);
    if (color) this.el.addEventListener('pointerdown', (e) => this.press(e));
  }

  /** Converts between a square and its place on screen, counted from the top left. */
  private place(n: number): number {
    return this.bottom === 'w' ? n ^ 56 : n ^ 7;
  }

  update(position: Position, lastMove: string | null, live: boolean): void {
    const moved = lastMove !== this.lastMove || position.fullmove !== this.position?.fullmove || position.turn !== this.position?.turn;
    if (moved && lastMove && this.position && lastMove[1] !== '@') {
      // Carry the element along so that the piece slides to its new square.
      const [from, to] = [squareIndex(lastMove), squareIndex(lastMove.slice(2))];
      const el = this.pieces.get(from);
      if (el && !position.board[from] && position.board[to]) {
        this.pieces.get(to)?.remove();
        this.pieces.delete(from);
        this.pieces.set(to, el);
      }
    }
    this.position = position;
    this.lastMove = lastMove;
    this.moves = live && this.color === position.turn ? legalMoves(position) : [];
    if (this.selected && !this.moves.some((m) => m.startsWith(this.selected!))) this.selected = null;

    for (let sq = 0; sq < 64; sq++) {
      const piece = position.board[sq];
      let el = this.pieces.get(sq);
      if (!piece) {
        el?.remove();
        this.pieces.delete(sq);
        continue;
      }
      if (!el) {
        el = h('div');
        this.pieces.set(sq, el);
        this.layer.append(el);
      }
      el.className = pieceClass(piece);
      const at = this.place(sq);
      el.style.transform = `translate(${(at & 7) * 100}%, ${(at >> 3) * 100}%)`;
    }
    this.paint();
  }

  private paint(): void {
    const { position, selected } = this;
    if (!position) return;
    const targets = new Set(selected ? this.moves.filter((m) => m.startsWith(selected)).map((m) => squareIndex(m.slice(2))) : []);
    const check = inCheck(position) ? position.board.indexOf(pieceOf(position.turn, 'k')) : -1;
    const last = this.lastMove
      ? [squareIndex(this.lastMove.slice(2)), ...(this.lastMove[1] === '@' ? [] : [squareIndex(this.lastMove)])]
      : [];
    this.squares.forEach((el, sq) => {
      const piece = position.board[sq];
      el.classList.toggle('last', last.includes(sq));
      el.classList.toggle('check', sq === check);
      el.classList.toggle('target', targets.has(sq));
      el.classList.toggle('taking', targets.has(sq) && piece !== null);
      el.classList.toggle('selected', selected === squareName(sq));
      if (this.color) {
        el.setAttribute('aria-label', `${squareName(sq)}${piece ? ` ${pieceName(piece)}` : ''}${targets.has(sq) ? ', possible move' : ''}`);
      }
    });
    this.onSelect(selected?.[1] === '@' ? (selected[0].toLowerCase() as DropType) : null);
  }

  private select(source: Source | null): void {
    this.selected = source && this.moves.some((m) => m.startsWith(source)) ? source : null;
    this.paint();
  }

  /** Plays the selected piece to a square if that is legal. */
  private playTo(sq: number): boolean {
    const move = this.selected && this.selected + squareName(sq);
    if (!move || !this.position || !this.moves.includes(move)) return false;
    this.selected = null;
    const { position } = applyMove(this.position, move);
    this.update(position, move, true);
    this.onMove(move);
    return true;
  }

  private tap(sq: number): void {
    if (this.playTo(sq)) return;
    const name = squareName(sq);
    this.select(this.selected === name ? null : name);
  }

  private squareAt(x: number, y: number): number | null {
    const box = this.el.getBoundingClientRect();
    const col = Math.floor(((x - box.left) / box.width) * 8);
    const row = Math.floor(((y - box.top) / box.height) * 8);
    return col < 0 || col > 7 || row < 0 || row > 7 ? null : this.place(row * 8 + col);
  }

  private press(e: PointerEvent): void {
    if (e.button !== 0) return;
    const sq = this.squareAt(e.clientX, e.clientY);
    if (sq === null || this.playTo(sq)) return;
    const wasSelected = this.selected === squareName(sq);
    this.select(squareName(sq));
    if (this.selected) this.drag(e, this.position!.board[sq]!, wasSelected, this.pieces.get(sq));
  }

  /** Picks a piece from the hand, by keyboard (no event) or by touch or mouse. */
  pick(type: DropType, e?: PointerEvent): void {
    if (!this.color) return;
    const source = `${type.toUpperCase()}@`;
    const wasSelected = this.selected === source;
    this.select(e || !wasSelected ? source : null);
    if (e && this.selected) this.drag(e, pieceOf(this.color, type), wasSelected);
  }

  /** Follows the pointer. A press without movement leaves the piece selected for a second tap. */
  private drag(start: PointerEvent, piece: string, wasSelected: boolean, original?: HTMLElement): void {
    const size = (this.el.clientWidth / 8) * (start.pointerType === 'mouse' ? 1 : 1.5);
    let ghost: HTMLElement | null = null;
    const stop = new AbortController();
    const follow = (e: PointerEvent) => {
      if (e.pointerId !== start.pointerId) return;
      if (!ghost && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 6) return;
      if (!ghost) {
        ghost = h('div', { className: `${pieceClass(piece)} ghost` });
        ghost.style.width = ghost.style.height = `${size}px`;
        document.body.append(ghost);
        original?.classList.add('lifted');
      }
      // On a touch screen, hold the piece above the finger so it stays visible.
      const lift = start.pointerType === 'mouse' ? size / 2 : size * 0.8;
      ghost.style.transform = `translate(${e.clientX - size / 2}px, ${e.clientY - lift}px)`;
      const over = this.squareAt(e.clientX, e.clientY);
      this.squares.forEach((el, sq) => el.classList.toggle('over', sq === over && el.classList.contains('target')));
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== start.pointerId) return;
      stop.abort();
      ghost?.remove();
      original?.classList.remove('lifted');
      this.squares.forEach((el) => el.classList.remove('over'));
      if (e.type === 'pointercancel') return;
      if (ghost) {
        const sq = this.squareAt(e.clientX, e.clientY);
        if (sq === null || !this.playTo(sq)) this.select(null);
      } else if (wasSelected) this.select(null);
    };
    addEventListener('pointermove', follow, { signal: stop.signal });
    addEventListener('pointerup', end, { signal: stop.signal });
    addEventListener('pointercancel', end, { signal: stop.signal });
  }
}
