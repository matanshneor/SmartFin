/**
 * A touch on the tab one is already on (Matan, 7.12): the screen of that tab
 * goes back to its top, as tabs do on a phone. The bar says which tab was
 * touched, and the tab's screen listens.
 */
type Listener = () => void;

const listeners = new Map<string, Set<Listener>>();

/** The screen of tab `name` listens; the answer stops the listening. */
export function onTabTop(name: string, listener: Listener): () => void {
  let set = listeners.get(name);
  if (!set) listeners.set(name, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** The bar: tab `name` was touched while it was the one in view. */
export function tabTop(name: string): void {
  listeners.get(name)?.forEach((listener) => listener());
}
