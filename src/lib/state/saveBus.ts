/**
 * Tiny pub/sub for "the game state was just saved". gameState emits after every save;
 * the Supabase sync layer subscribes and debounces a cloud push. Kept separate so
 * gameState never imports the sync layer (which imports gameState back).
 */
export type SavedState = Record<string, unknown>;

type Listener = (state: SavedState) => void;
const listeners: Listener[] = [];

export function onStateSaved(fn: Listener) {
  listeners.push(fn);
}

export function emitStateSaved(state: SavedState) {
  for (const fn of listeners) fn(state);
}
