import type { FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';
import {
  signal,
  useComputed,
  useSignal,
  useSignalEffect,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';
import { For } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import Rippler from '../../../../Rippler';
import type { JSONValue } from '../../../../../svgo/schemaTypes';
import { afterRender } from '../../../../../utils/afterRender';
import { announce } from '../../../../../utils/announce';
import { prefersReducedMotion } from '../../../../../utils/motion';

type ItemValue = string | Record<string, string>;

interface Item {
  key: number;
  value: Signal<ItemValue>;
}

interface Field {
  name: string;
  label: string;
  placeholder?: string;
}

interface Props {
  /** A string[], or a record[] if `fields` is given. */
  value: Signal<JSONValue>;
  /** For lists of records: one input per field. */
  fields?: Field[];
  placeholder?: string;
  /** Whether entries can be reordered. */
  ordered?: boolean;
  label: string;
  disabled?: ReadonlySignal<boolean>;
}

interface Drag {
  pointerId: number;
  key: number;
  row: HTMLElement;
  handle: HTMLElement;
  scroller: HTMLElement | null;
  startY: number;
  startScroll: number;
  lastY: number;
  /** Index of the row the item would be dropped before (or the length, for the end). */
  dropIndex: number;
  frame: number;
  lastTime: number;
  cleanUp: () => void;
}

let nextKey = 0;

const removeSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`;
const handleSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4m6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4M9 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4m6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4m-6 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4m6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4"/></svg>`;

const moveDuration = 200;
const moveEasing = 'cubic-bezier(0.2, 0, 0, 1)';
/** Auto-scroll speed at the edge of the scroller, in px per ms. */
const maxScrollSpeed = 1;

/** The text that identifies an entry, for accessible names and announcements. */
function itemText(value: ItemValue): string {
  const text =
    typeof value === 'string'
      ? value
      : (Object.values(value).find(Boolean) ?? '');
  return text.trim() || 'empty entry';
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let el = element.parentElement; el; el = el.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/**
 * Resolves in the next frame's rendering step, before it paints. Preact's
 * renders (microtasks) have happened by then, and nothing has been painted
 * since the current task, so FLIP animations started here don't flicker.
 * afterRender's setTimeout can run after a paint.
 */
const beforeNextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/**
 * Edits a list with one row per entry. Rows can be added and removed, and
 * reordered by dragging their handle (or Alt+Up/Down on the handle) if order
 * matters.
 *
 * While dragging, the row follows the pointer and a marker shows where it'll
 * land. The list itself only changes on release, so rows don't jitter about.
 *
 * Rows have their own keys, rather than being keyed by value, since entries
 * can repeat or be empty.
 */
const ListEditor: FunctionComponent<Props> = ({
  value,
  fields,
  placeholder,
  ordered,
  label,
  disabled,
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  const items = useSignal<Item[]>([]);
  const draggingKey = useSignal<number | null>(null);
  /** A dropped row, which stays above the others while it slides into place. */
  const landingKey = useSignal<number | null>(null);
  const drag = useRef<Drag | null>(null);
  const emptyRecord = () =>
    Object.fromEntries((fields ?? []).map((field) => [field.name, '']));

  const currentValues = () => items.peek().map((item) => item.value.peek());
  const indexOf = (key: number) =>
    items.peek().findIndex((item) => item.key === key);
  const rowFor = (key: number) =>
    listRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`) ?? null;

  // Follow outside changes (like a reset), unless they came from here.
  useSignalEffect(() => {
    const incoming = (value.value ?? []) as ItemValue[];
    if (JSON.stringify(incoming) === JSON.stringify(currentValues())) return;
    items.value = incoming.map((v) => ({
      key: nextKey++,
      value: signal<ItemValue>(v),
    }));
  });

  const commit = () => {
    value.value = currentValues() as JSONValue;
  };

  const focusRow = async (key: number, selector = 'input') => {
    await afterRender();
    rowFor(key)?.querySelector<HTMLElement>(selector)?.focus();
  };

  /**
   * Makes a change to the rows, then animates each row from where it was to
   * where it is now. `startRects` overrides where a row starts from, such as a
   * dragged row's position under the pointer.
   */
  const animateChange = async (
    change: () => void,
    {
      startRects = new Map<HTMLElement, DOMRect>(),
      afterChange,
    }: {
      startRects?: Map<HTMLElement, DOMRect>;
      afterChange?: () => void;
    } = {},
  ) => {
    const rows = [...listRef.current!.children] as HTMLElement[];
    // Measure without any animations still in flight.
    for (const row of rows) {
      for (const animation of row.getAnimations()) animation.finish();
    }
    const before = new Map(
      rows.map((row) => [
        row,
        startRects.get(row) ?? row.getBoundingClientRect(),
      ]),
    );
    change();
    await beforeNextPaint();
    // Scrolling happens before measuring, so the rows animate from where they
    // were on screen.
    afterChange?.();
    if (prefersReducedMotion()) return;

    const animations: Promise<unknown>[] = [];
    for (const [row, rect] of before) {
      if (!row.isConnected) continue;
      const offset = rect.top - row.getBoundingClientRect().top;
      if (Math.abs(offset) < 0.5) continue;
      animations.push(
        row
          .animate(
            { translate: [`0 ${offset}px`, '0 0'] },
            { duration: moveDuration, easing: moveEasing },
          )
          .finished.catch(() => {}),
      );
    }
    await Promise.all(animations);
  };

  /** Moves an entry, keeping focus on its handle. */
  const moveEntry = async (
    key: number,
    to: number,
    startRects?: Map<HTMLElement, DOMRect>,
  ) => {
    const from = indexOf(key);
    if (from === to) return;
    const item = items.peek()[from];
    await animateChange(
      () => {
        const next = [...items.peek()];
        next.splice(from, 1);
        next.splice(to, 0, item);
        items.value = next;
        commit();
      },
      {
        startRects,
        afterChange: () => {
          const row = rowFor(key);
          row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          row
            ?.querySelector<HTMLElement>(`.${styles.handle}`)
            ?.focus({ preventScroll: true });
        },
      },
    );
    announce(
      `${itemText(item.value.peek())}, moved to position ${to + 1} of ${items.peek().length}.`,
    );
  };

  const insertAfter = (index: number) => {
    const item = {
      key: nextKey++,
      value: signal<ItemValue>(fields ? emptyRecord() : ''),
    };
    const next = [...items.peek()];
    next.splice(index + 1, 0, item);
    items.value = next;
    commit();
    focusRow(item.key);
  };

  const remove = (index: number, { focusPrevious = false } = {}) => {
    const current = items.peek();
    const next = current.filter((_, i) => i !== index);
    items.value = next;
    commit();
    const neighbour = focusPrevious
      ? current[index - 1]
      : (current[index + 1] ?? current[index - 1]);
    if (neighbour) focusRow(neighbour.key);
  };

  const onHandleKeyDown = (event: KeyboardEvent, key: number) => {
    if (drag.current) return;
    if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const to = indexOf(key) + (event.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= items.peek().length) return;
    moveEntry(key, to);
  };

  /** Positions the dragged row and the drop marker for the current pointer. */
  const updateDrag = () => {
    const current = drag.current;
    if (!current) return;
    const list = listRef.current!;
    const { row, scroller } = current;
    const scrolled = scroller ? scroller.scrollTop - current.startScroll : 0;
    row.style.translate = `0 ${current.lastY - current.startY + scrolled}px`;

    // Find the drop spot from layout positions, which ignore the dragged
    // row's translate.
    const rows = [...list.children] as HTMLElement[];
    const y = clamp(
      current.lastY - list.getBoundingClientRect().top - list.clientTop,
      0,
      list.clientHeight,
    );
    let dropIndex = rows.findIndex(
      (other) => y < other.offsetTop + other.offsetHeight / 2,
    );
    if (dropIndex === -1) dropIndex = rows.length;
    current.dropIndex = dropIndex;

    const from = rows.indexOf(row);
    // Dropping either side of its own slot wouldn't move it.
    if (dropIndex === from || dropIndex === from + 1) {
      delete list.dataset.drop;
      return;
    }
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const previous = rows[dropIndex - 1];
    const next = rows[dropIndex];
    const markerY = previous
      ? previous.offsetTop + previous.offsetHeight + gap / 2
      : next.offsetTop - gap / 2;
    list.style.setProperty('--drop-y', `${markerY}px`);
    list.dataset.drop = '';
  };

  /** Scrolls the panel while the pointer is near (or past) its top or bottom. */
  const autoScroll = (time: number) => {
    const current = drag.current;
    if (!current) return;
    const elapsed = Math.min(time - current.lastTime, 50);
    current.lastTime = time;
    const { scroller, row } = current;

    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      // The sticky headings cover the top of the scroller.
      const top =
        rect.top +
        scroller.clientTop +
        (parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0);
      const bottom = rect.top + scroller.clientTop + scroller.clientHeight;
      const zone = Math.min(row.offsetHeight, (bottom - top) / 3);
      let speed = 0;
      if (current.lastY < top + zone) {
        speed = -Math.min((top + zone - current.lastY) / zone, 2);
      } else if (current.lastY > bottom - zone) {
        speed = Math.min((current.lastY - (bottom - zone)) / zone, 2);
      }
      if (speed !== 0) {
        const before = scroller.scrollTop;
        scroller.scrollTop += speed * maxScrollSpeed * elapsed;
        if (scroller.scrollTop !== before) updateDrag();
      }
    }
    current.frame = requestAnimationFrame(autoScroll);
  };

  const endDrag = async ({ drop }: { drop: boolean }) => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    current.cleanUp();
    cancelAnimationFrame(current.frame);
    const list = listRef.current!;
    delete list.dataset.drop;

    const { row, key } = current;
    const startRects = new Map([[row, row.getBoundingClientRect()]]);
    row.style.translate = '';
    // It settles (scale, shadow) while it slides, rather than after.
    draggingKey.value = null;
    landingKey.value = key;

    const from = indexOf(key);
    const to =
      current.dropIndex > from ? current.dropIndex - 1 : current.dropIndex;

    if (drop && to !== from) {
      await moveEntry(key, to, startRects);
    } else {
      // Glide back to its slot.
      await animateChange(() => {}, { startRects });
      if (!drop)
        announce(
          `Move of ${itemText(items.peek()[from].value.peek())} cancelled.`,
        );
    }
    if (landingKey.peek() === key) landingKey.value = null;
  };

  const onHandlePointerDown = (event: PointerEvent, key: number) => {
    // Follow one pointer at a time, so a second touch can't start another drag.
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    const row = handle.closest('li')!;
    for (const animation of row.getAnimations()) animation.finish();
    handle.setPointerCapture(event.pointerId);
    const scroller = scrollParent(listRef.current!);

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      drag.current!.lastY = moveEvent.clientY;
      updateDrag();
    };
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== event.pointerId) return;
      endDrag({ drop: true });
    };
    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== event.pointerId) return;
      endDrag({ drop: false });
    };
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape') return;
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      endDrag({ drop: false });
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
    handle.addEventListener('lostpointercapture', onCancel);
    scroller?.addEventListener('scroll', updateDrag);
    // Capture, so Escape cancels the drag before anything else handles it.
    addEventListener('keydown', onKeyDown, { capture: true });

    drag.current = {
      pointerId: event.pointerId,
      key,
      row,
      handle,
      scroller,
      startY: event.clientY,
      startScroll: scroller?.scrollTop ?? 0,
      lastY: event.clientY,
      dropIndex: indexOf(key),
      frame: requestAnimationFrame((time) => {
        drag.current!.lastTime = time;
        autoScroll(time);
      }),
      lastTime: 0,
      cleanUp: () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onCancel);
        handle.removeEventListener('lostpointercapture', onCancel);
        scroller?.removeEventListener('scroll', updateDrag);
        removeEventListener('keydown', onKeyDown, { capture: true });
        if (handle.hasPointerCapture(event.pointerId)) {
          handle.releasePointerCapture(event.pointerId);
        }
      },
    };
    draggingKey.value = key;
  };

  const onInputKeyDown = (event: KeyboardEvent, key: number) => {
    const input = event.currentTarget as HTMLInputElement;
    const index = indexOf(key);
    if (event.key === 'Enter') {
      event.preventDefault();
      insertAfter(index);
    } else if (
      event.key === 'Backspace' &&
      input.value === '' &&
      !fields &&
      items.peek().length > 0
    ) {
      event.preventDefault();
      remove(index, { focusPrevious: true });
    }
  };

  const isEmpty = useComputed(() => items.value.length === 0);

  return (
    <div class={styles.editor}>
      <ul ref={listRef} class={styles.list} aria-label={label}>
        <For each={items} getKey={(item) => item.key}>
          {(item) => {
            const text = useComputed(() => itemText(item.value.value));
            return (
              <li
                data-key={item.key}
                class={useComputed(() =>
                  draggingKey.value === item.key
                    ? `${styles.row} ${styles.dragging}`
                    : landingKey.value === item.key
                      ? `${styles.row} ${styles.landing}`
                      : styles.row,
                )}
              >
                {ordered && (
                  <button
                    type="button"
                    class={styles.handle}
                    title="Drag to reorder (or Alt+Up/Down)"
                    aria-label={useComputed(() => `Move ${text.value}`)}
                    aria-description="Alt+Up or Alt+Down to move"
                    disabled={disabled}
                    onPointerDown={(event) =>
                      onHandlePointerDown(event, item.key)
                    }
                    onKeyDown={(event) => onHandleKeyDown(event, item.key)}
                    dangerouslySetInnerHTML={{ __html: handleSVG }}
                  />
                )}
                <div class={styles.inputs}>
                  {fields ? (
                    fields.map((field) => (
                      <input
                        type="text"
                        spellcheck={false}
                        aria-label={field.label}
                        placeholder={field.placeholder ?? field.label}
                        disabled={disabled}
                        value={useComputed(
                          () =>
                            (item.value.value as Record<string, string>)[
                              field.name
                            ] ?? '',
                        )}
                        onInput={(event) => {
                          item.value.value = {
                            ...(item.value.peek() as Record<string, string>),
                            [field.name]: event.currentTarget.value,
                          };
                          commit();
                        }}
                        onKeyDown={(event) => onInputKeyDown(event, item.key)}
                      />
                    ))
                  ) : (
                    <input
                      type="text"
                      spellcheck={false}
                      aria-label={label}
                      placeholder={placeholder}
                      disabled={disabled}
                      value={item.value as Signal<string>}
                      onInput={(event) => {
                        item.value.value = event.currentTarget.value;
                        commit();
                      }}
                      onKeyDown={(event) => onInputKeyDown(event, item.key)}
                    />
                  )}
                </div>
                <button
                  type="button"
                  class={styles.remove}
                  title="Remove"
                  aria-label={useComputed(() => `Remove ${text.value}`)}
                  disabled={disabled}
                  onClick={() => remove(indexOf(item.key))}
                >
                  <span
                    class={styles.icon}
                    dangerouslySetInnerHTML={{ __html: removeSVG }}
                  />
                  <Rippler />
                </button>
              </li>
            );
          }}
        </For>
      </ul>
      <button
        type="button"
        class={styles.add}
        disabled={disabled}
        onClick={() => insertAfter(items.peek().length - 1)}
      >
        <span aria-hidden="true">+</span>{' '}
        {/* No ripple: the button moves down as the row is added, which is
            feedback enough, and the ripple would be left behind. */}
        {useComputed(() => (isEmpty.value ? `Add` : 'Add another'))}
      </button>
    </div>
  );
};

export { ListEditor as default };
