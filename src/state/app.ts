import { signal } from '@preact/signals';

export interface Input {
  source: string;
  filename: string;
}

export const input = signal<Input | null>(null);
export const showMenu = signal(true);
export const menuSpinner = signal(false);
/** Preview on a dark background, so light images can be seen. */
export const darkBackground = signal(false);
/** The current output, for global copy and download. */
export const output = signal<{ text: string; filename: string } | null>(null);

export type TabName = 'Image' | 'Markup';
export const activeTab = signal<TabName>('Image');

let openController: AbortController | undefined;
let beforeOpen: () => Promise<unknown> = () => Promise.resolve();

/** Lets the app delay opening until the optimiser code has loaded. */
export function setBeforeOpen(fn: () => Promise<unknown>) {
  beforeOpen = fn;
}

async function readSource(
  data: string | Blob | URL,
  signal: AbortSignal,
): Promise<string> {
  if (typeof data === 'string') return data;
  if (data instanceof Blob) return data.text();
  const response = await fetch(data, { signal });
  if (!response.ok) throw Error(`Couldn't fetch ${data}`);
  return response.text();
}

export async function openSVG(
  data: string | Blob | URL,
  filename: string,
): Promise<void> {
  openController?.abort();
  const controller = new AbortController();
  openController = controller;
  const { signal } = controller;
  menuSpinner.value = true;

  try {
    const source = await readSource(data, signal);
    await beforeOpen();
    signal.throwIfAborted();
    input.value = { source, filename };
    showMenu.value = false;
  } catch (error) {
    if (signal.aborted) return;
    const { showToast } = await import('./toasts');
    showToast(`Couldn't open file: ${(error as Error).message}`);
  } finally {
    if (openController === controller) menuSpinner.value = false;
  }
}
