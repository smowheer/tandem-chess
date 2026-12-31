import { BOT_LEVELS, type Settings } from '../net/protocol';
import { h } from './dom';

const TIMES = [
  [3, 0], [5, 0], [5, 3], [10, 0],
] as const;

function choice<T>(legend: string, options: { label: string; value: T; disabled?: boolean }[], chosen: T, pick: (value: T) => void): HTMLElement {
  const name = `choice-${legend}`;
  return h('fieldset', { className: 'choice' },
    h('legend', {}, legend),
    h('div', { className: 'options' }, ...options.map(({ label, value, disabled }) =>
      h('label', {},
        h('input', { type: 'radio', name, checked: value === chosen, disabled, onchange: () => pick(value) }),
        h('span', {}, label)))));
}

/** The host's controls. `minHumans` keeps people who already joined from being locked out. */
export function settingsForm(settings: Settings, change: (settings: Settings) => void, minHumans = 1): HTMLElement {
  let current = settings;
  const set = (patch: Partial<Settings>) => change((current = { ...current, ...patch }));
  const { minutes, increment } = settings.time;
  const time = TIMES.findIndex(([m, i]) => m === minutes && i === increment);
  return h('div', { className: 'settings' },
    choice('People playing', [1, 2, 3, 4].map((n) => ({ label: String(n), value: n, disabled: n < minHumans })),
      settings.humans, (humans) => set({ humans })),
    choice('Minutes per player', TIMES.map(([m, i], value) => ({ label: i ? `${m} + ${i}s` : String(m), value })),
      time, (n) => set({ time: { minutes: TIMES[n][0], increment: TIMES[n][1] } })),
    choice('Bot strength', BOT_LEVELS.map((value) => ({ label: value[0].toUpperCase() + value.slice(1), value })),
      settings.level, (level) => set({ level })));
}
