import { isTauri, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Category } from './catalog';

export type Bindings = [string, string, string];
export interface Preferences { tabs: Bindings; topmost: boolean }
export interface Bootstrap { settings: Preferences; selected?: Category; warning?: string; fullscreen: boolean }
export const defaults = (): Preferences => ({ tabs: ['Ctrl+Alt+F8', 'Ctrl+Alt+F9', 'Ctrl+Alt+F10'], topmost: false });

export const native = isTauri();
export const bootstrap = () => native ? invoke<Bootstrap>('bootstrap') : Promise.resolve<Bootstrap>({
  settings: defaults(), fullscreen: Boolean(document.fullscreenElement),
});
export const listenShortcut = (callback: (tab: Category) => void) => native
  ? listen<Category>('tab-shortcut', event => callback(event.payload))
  : Promise.resolve(() => {});
export const saveHotkeys = (tabs: Bindings) => native
  ? invoke<Preferences>('save_hotkeys', { tabs })
  : Promise.resolve({ ...defaults(), tabs });
export const setTopmost = (enabled: boolean) => native ? invoke<void>('set_topmost', { enabled }) : Promise.resolve();
export async function toggleFullscreen() {
  if (native) return invoke<boolean>('toggle_fullscreen');
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
  return Boolean(document.fullscreenElement);
}
