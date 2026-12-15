import { signal } from '@preact/signals';

import { announce } from '../utils/announce';

export interface Toast {
  id: number;
  message: string;
  actions: string[];
  resolve: (action: string | null) => void;
}

export const toasts = signal<Toast[]>([]);
let nextId = 0;

/**
 * Shows a message. Resolves with the clicked action's label, or null if it's
 * dismissed or times out.
 */
export function showToast(
  message: string,
  {
    actions = [],
    duration = actions.length > 0 ? 8000 : 4000,
  }: { actions?: string[]; duration?: number } = {},
): Promise<string | null> {
  return new Promise((resolve) => {
    const id = nextId++;
    const toast: Toast = {
      id,
      message,
      actions,
      resolve: (action) => {
        clearTimeout(timeout);
        toasts.value = toasts.value.filter((t) => t.id !== id);
        resolve(action);
      },
    };
    const timeout = setTimeout(() => toast.resolve(null), duration);
    toasts.value = [...toasts.value, toast];
    // Only the message is announced, not the button names.
    announce(actions.length > 0 ? `${message}. Actions available.` : message);
  });
}
