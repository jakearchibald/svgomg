import type { FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import { For } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import { toasts, type Toast } from '../../state/toasts';

/**
 * The toasts live in one named region, so screen reader users can find them.
 * It's a manual popover, so it's in the top layer, above everything else,
 * and stays until the script hides it. Toasts are announced by `showToast`,
 * since a live region here would also read out the buttons.
 */
const Toasts: FunctionComponent = () => {
  const regionRef = useRef<HTMLDivElement>(null);
  // Where focus was before it moved into a toast, to return it there when the
  // last toast is dismissed.
  const returnFocus = useRef<HTMLElement | null>(null);

  useSignalEffect(() => {
    const region = regionRef.current;
    if (!region) return;
    const show = toasts.value.length > 0;
    if (show !== region.matches(':popover-open')) {
      region.togglePopover(show);
    }
  });

  const resolve = (toast: Toast, action: string | null, event: Event) => {
    const toastEl = (event.currentTarget as HTMLElement).closest('li')!;
    const hadFocus = toastEl.contains(document.activeElement);
    // Another toast to move focus to, so focus isn't dropped to the page.
    const next =
      toastEl.nextElementSibling ?? toastEl.previousElementSibling ?? null;
    toast.resolve(action);
    if (!hadFocus) return;
    if (next) {
      next.querySelector('button')?.focus();
    } else {
      returnFocus.current?.focus();
    }
  };

  return (
    <div
      ref={regionRef}
      class={styles.toasts}
      popover="manual"
      role="region"
      aria-label="Notifications"
      onFocusIn={(event) => {
        const from = event.relatedTarget as HTMLElement | null;
        if (from && !regionRef.current!.contains(from)) {
          returnFocus.current = from;
        }
      }}
    >
      <ul class={styles.list}>
        <For each={toasts} getKey={(toast) => toast.id}>
          {(toast) => (
            <li class={styles.toast}>
              <span class={styles.message}>{toast.message}</span>
              {toast.actions.map((action) => (
                <button
                  type="button"
                  class={styles.action}
                  onClick={(event) => resolve(toast, action, event)}
                >
                  {action}
                </button>
              ))}
              <button
                type="button"
                class={styles.action}
                onClick={(event) => resolve(toast, null, event)}
              >
                Dismiss
              </button>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};

export { Toasts as default };
