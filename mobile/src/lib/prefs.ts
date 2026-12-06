/**
 * The small things this phone remembers between openings of the app (the
 * site keeps the same in `localStorage`):
 *
 * - the category used last for each type, which a new transaction opens on
 *   (`sf_last_cat_<type>`)
 * - the home screen's notes that were closed with ✕ (`sf_dismissed_alerts`)
 * - who was in the family at the last visit, to say once that someone joined
 *   (`sf_known_members_<family>`)
 * - when "project finished?" was put off with "לא עכשיו", for each project
 *   (`sf_quiet_later`)
 *
 * Notes, people and projects are kept as short marks (`shortKey`), never as their
 * words or ids. Forgotten when someone signs in or out: the next person on
 * this phone starts with nothing of the one before.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { shortKey, withDismissed } from './home';

type Held = { cats: Record<string, string>; gone: string[]; members: Record<string, string[]>; quiet: Record<string, number> };

const KEYS: Record<keyof Held, string> = {
  cats: 'sf_last_cat', gone: 'sf_dismissed', members: 'sf_known_members', quiet: 'sf_quiet_later',
};
const NAMES = Object.keys(KEYS) as (keyof Held)[];

const nothing = (): Held => ({ cats: {}, gone: [], members: {}, quiet: {} });

let held = nothing();
let reading: Promise<void> | null = null;
let known = false;
// Raised by `forgetPrefs`: what a read began before it belongs to whoever was here then
let epoch = 0;
let revision = 0;
const listeners = new Set<() => void>();

const changed = () => {
  revision++;
  listeners.forEach((listener) => listener());
};

const store = Platform.OS === 'web'
  ? {
      get: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
      set: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
      clear: async (key: string) => globalThis.localStorage?.removeItem(key),
    }
  : {
      get: (key: string) => SecureStore.getItemAsync(key),
      set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      clear: (key: string) => SecureStore.deleteItemAsync(key),
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

async function read(): Promise<void> {
  const asked = epoch;
  const found = nothing();
  await Promise.all(NAMES.map(async (name) => {
    try {
      const raw = await store.get(KEYS[name]);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (name === 'gone') found.gone = strings(parsed);
      else if (isRecord(parsed)) {
        for (const [key, value] of Object.entries(parsed)) {
          if (name === 'cats' && typeof value === 'string') found.cats[key] = value;
          if (name === 'members') found.members[key] = strings(value);
          if (name === 'quiet' && typeof value === 'number') found.quiet[key] = value;
        }
      }
    } catch {
      // Nothing kept, or unreadable: the same as nothing
    }
  }));
  if (asked !== epoch) return;
  // What was remembered while the read was on its way wins over what was read
  held = {
    cats: { ...found.cats, ...held.cats },
    gone: held.gone.reduce(withDismissed, found.gone),
    members: { ...found.members, ...held.members },
    quiet: { ...found.quiet, ...held.quiet },
  };
  known = true;
  changed();
}

/** Reads what was kept, once. Until it has, nothing is remembered; a failure is the same as nothing. */
export function loadPrefs(): Promise<void> {
  reading ??= read();
  return reading;
}

function keep(name: keyof Held) {
  store.set(KEYS[name], JSON.stringify(held[name])).catch(() => {});
}

/** True once what this phone remembers has been read: before that, "not remembered" is not yet known. */
export const prefsKnown = () => known;
export const prefsRevision = () => revision;
export function subscribePrefs(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function lastCategory(type: string): string | null {
  return held.cats[type] ?? null;
}

export function rememberCategory(type: string, id: string): void {
  if (held.cats[type] === id) return;
  held = { ...held, cats: { ...held.cats, [type]: id } };
  keep('cats');
}

/** The marks of the notes closed on this phone. */
export function dismissed(): string[] {
  return held.gone;
}

export function dismiss(mark: string): void {
  const next = withDismissed(held.gone, mark);
  if (next === held.gone) return;
  held = { ...held, gone: next };
  keep('gone');
  changed();
}

/** Who was in this family at the last visit; `null` on the first visit on this phone. */
export function knownMembers(family: string): string[] | null {
  return held.members[family] ?? null;
}

export function rememberMembers(family: string, marks: string[]): void {
  // One family at a time: a person belongs to one
  held = { ...held, members: { [family]: marks } };
  keep('members');
}

/** When "project finished?" was put off for this project on this phone; `null` if never. */
export function quietPutOff(projectId: string): number | null {
  return held.quiet[shortKey(projectId)] ?? null;
}

export function putOffQuiet(projectId: string, at: number = Date.now()): void {
  held = { ...held, quiet: { ...held.quiet, [shortKey(projectId)]: at } };
  keep('quiet');
  changed();
}

export async function forgetPrefs(): Promise<void> {
  epoch++;
  held = nothing();
  reading = null;
  // Nothing is kept now, and that is known
  known = true;
  changed();
  await Promise.all(NAMES.map((name) => store.clear(KEYS[name]).catch(() => {})));
}
