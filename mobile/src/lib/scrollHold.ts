/**
 * A row pulled aside holds the list under it still (Matan, 8.12): while the
 * finger drags a transaction's row sideways, the screen does not also creep
 * up or down. The row says when it is held, and the screens' scrollers listen.
 */
type Listener = (held: boolean) => void;

const listeners = new Set<Listener>();

/** A scroller listens; the answer stops the listening. */
export function onScrollHold(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A row was taken by the finger (`true`) or let go (`false`). */
export function holdScroll(held: boolean): void {
  listeners.forEach((listener) => listener(held));
}
