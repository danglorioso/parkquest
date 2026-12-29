import { requireOptionalNativeModule } from 'expo';

export type HomeShortcut = {
  id: string;
  title: string;
  /** An SF Symbol name. */
  symbol?: string;
};

type HomeShortcutsNative = {
  addListener(event: 'onShortcut', listener: () => void): { remove(): void };
  set(items: HomeShortcut[]): Promise<void>;
  take(): Promise<string | null>;
};

// Null on builds made before this module existed (an old dev client running a
// newer JS bundle); there's just no menu then.
const native = requireOptionalNativeModule<HomeShortcutsNative>('HomeShortcuts');

/** Replaces the menu from a long press on the app icon. An empty list clears it. */
export function setHomeShortcuts(items: HomeShortcut[]): void {
  native?.set(items).catch(() => {});
}

/**
 * Calls back with each shortcut picked, including one that launched the app
 * before this was listening. Returns a function that stops listening.
 */
export function onHomeShortcut(callback: (id: string) => void): () => void {
  if (!native) return () => {};
  const take = () => { native.take().then(id => { if (id) callback(id); }).catch(() => {}); };
  const sub = native.addListener('onShortcut', take);
  take();
  return () => sub.remove();
}
