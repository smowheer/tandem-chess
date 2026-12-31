import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ToPlayer } from '../src/net/protocol';
import { Room } from '../src/net/room';

function setup(humans: number) {
  let now = 1000;
  const room = new Room('ABC234', { ...DEFAULT_SETTINGS, humans }, () => now);
  const inbox: Record<string, ToPlayer[]> = {};
  const join = (token: string) => {
    inbox[token] = [];
    return room.join(token, token, (m) => inbox[token].push(m));
  };
  const last = (token: string) => inbox[token].at(-1)!;
  return { room, join, last, pass: (ms: number) => { now += ms; } };
}

describe('room', () => {
  it('admits as many people as configured and makes the first two a team', () => {
    const { room, join, last } = setup(2);
    join('host');
    join('ann');
    expect(room.seats).toEqual([1, null, null, 2]);
    expect(join('bob')).toBeNull();
    expect(last('bob')).toEqual({ t: 'refused', reason: 'full' });
  });

  it('gives everyone five minutes unless the host changes it', () => {
    const { room, join } = setup(1);
    join('host');
    room.start();
    expect(room.match).toMatchObject({ clocks: [300_000, 300_000, 300_000, 300_000], increment: 0 });
  });

  it('lets people change seats until the start, and bots play the empty ones', () => {
    const { room, join } = setup(2);
    join('host');
    const ann = join('ann')!;
    room.handle(ann, { t: 'seat', seat: 0 }); // taken by the host
    expect(room.seats).toEqual([1, null, null, 2]);
    room.handle(ann, { t: 'seat', seat: 1 });
    expect(room.seats).toEqual([1, 2, null, null]);
    room.start();
    room.handle(ann, { t: 'seat', seat: 2 });
    expect(room.seats).toEqual([1, 2, null, null]);
    expect(([0, 1, 2, 3] as const).map((s) => room.isBot(s))).toEqual([false, false, true, true]);
    expect(room.botTurns()).toEqual([{ seat: 2, ply: 0 }]);
  });

  it('lets the host set the bot strength until the start', () => {
    const { room, join } = setup(1);
    join('host');
    room.configure({ ...room.settings, level: 'expert' });
    room.start();
    room.configure({ ...room.settings, level: 'easy' });
    expect(room.settings.level).toBe('expert');
  });

  it('never sends anybody else’s secret token', () => {
    const { join, last } = setup(2);
    join('host');
    join('ann');
    expect(JSON.stringify(last('ann'))).not.toContain('token');
  });

  it('lets a player move only their own pieces, and puts them back after a reconnect', () => {
    const { room, join, pass } = setup(2);
    join('host');
    const ann = join('ann')!;
    room.start();
    pass(4000);
    room.handle(ann, { t: 'move', move: 'e2e4', ply: 0 }); // it is white's turn; Ann is black on board B
    expect(room.match!.boards.map((b) => b.ply)).toEqual([0, 0]);
    expect(room.move(2, 'e2e4', 0)).toBe(true);
    room.handle(ann, { t: 'move', move: 'e7e5', ply: 1 });
    expect(room.match!.boards[1].ply).toBe(2);
    expect(join('ann')!.id).toBe(ann.id);
  });

  it('has a bot agree to resign, but asks a human teammate', () => {
    const one = setup(1);
    const host = one.join('host')!;
    one.room.start();
    one.room.handle(host, { t: 'resign', agree: true });
    expect(one.room.match!.result).toMatchObject({ winner: 1, reason: 'resigned' });

    const two = setup(2);
    const a = two.join('host')!;
    const b = two.join('ann')!;
    two.room.start();
    two.room.handle(a, { t: 'resign', agree: true });
    expect(two.room.match!.result).toBeNull();
    two.room.handle(b, { t: 'resign', agree: true });
    expect(two.room.match!.result).toMatchObject({ winner: 1, reason: 'resigned' });
  });

  it('does not charge anyone for time the host’s phone was asleep, and survives a reload', () => {
    const { room, join, pass } = setup(1);
    join('host');
    room.start();
    for (let i = 0; i < 6; i++) { pass(1000); room.tick(); }
    pass(60_000);
    room.tick();
    expect(room.view().match!.clocks[0]).toBe(298_000);
    const saved = JSON.parse(JSON.stringify(room.snapshot()));
    const again = Room.restore(saved, () => 9_999_999);
    expect(again.view().match!.clocks[0]).toBe(298_000);
  });
});
