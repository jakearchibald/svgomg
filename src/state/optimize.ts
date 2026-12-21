import { computed, effect, signal } from '@preact/signals';
import { compressedSize } from '../compress';
import { getDimensions, optimize } from '../svgo';
import type { OptimizeResult, SVGDimensions } from '../svgo/types';
import KeyValCache from '../utils/KeyValCache';
import { input, output } from './app';
import { compression, settingsSnapshot, showOriginal } from './settings';

/** Something the preview can render. */
export interface RenderableSVG extends SVGDimensions {
  markup: string;
}

const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';

/** The input, once its dimensions are known. */
export const inputSVG = signal<RenderableSVG | null>(null);

effect(() => {
  const current = input.value;
  inputSVG.value = null;
  if (!current) return;

  const controller = new AbortController();
  getDimensions(current.source, { signal: controller.signal })
    .then((dimensions) => {
      inputSVG.value = { markup: current.source, ...dimensions };
    })
    .catch((error) => {
      if (isAbort(error)) return;
      // Can't be parsed. The optimise step will report the error.
      inputSVG.value = { markup: current.source, width: 300, height: 150 };
    });
  return () => controller.abort();
});

export const optimized = signal<OptimizeResult | null>(null);
export const optimizeError = signal<string | null>(null);
/** True while an optimisation is running. */
export const optimizing = signal(false);

const resultCache = new KeyValCache<string, OptimizeResult>(10);
/** The input the cached results are for. */
let cachedInput: unknown = null;

effect(() => {
  const current = input.value;
  const settings = settingsSnapshot.value;
  // Results are for a particular input. This is cleared here rather than in
  // a separate effect, which could run after this one and let a new input
  // pick up the previous input's result.
  if (current !== cachedInput) {
    resultCache.clear();
    cachedInput = current;
    // Otherwise the previous input's result is shown, copied and downloaded
    // (under the new filename) until the new one is ready.
    optimized.value = null;
    optimizeError.value = null;
  }
  // A run that's cancelled leaves this to the next run, so it must also be
  // cleared when there isn't one, or it gets stuck (e.g. changing a setting
  // and back, before the first run finishes).
  if (!current) {
    optimized.value = null;
    optimizing.value = false;
    return;
  }

  const cacheKey = JSON.stringify(settings);
  const cached = resultCache.get(cacheKey);
  if (cached) {
    optimized.value = cached;
    optimizeError.value = null;
    optimizing.value = false;
    return;
  }

  const controller = new AbortController();
  optimizing.value = true;
  optimize(current.source, settings, { signal: controller.signal })
    .then((result) => {
      resultCache.set(cacheKey, result);
      optimized.value = result;
      optimizeError.value = null;
    })
    .catch((error) => {
      if (isAbort(error)) return;
      optimized.value = null;
      optimizeError.value = (error as Error).message;
    })
    .finally(() => {
      if (!controller.signal.aborted) optimizing.value = false;
    });
  return () => controller.abort();
});

// Publish the output for download, copy, and global shortcuts.
effect(() => {
  const result = optimized.value;
  const current = input.value;
  output.value =
    result && current
      ? { text: result.markup, filename: current.filename }
      : null;
});

/** What the preview and code view show. */
export const activeSVG = computed<RenderableSVG | null>(() => {
  const result = optimized.value;
  if (showOriginal.value || !result) return inputSVG.value;
  return { markup: result.markup, width: result.width, height: result.height };
});

/** What the code view shows. */
export const activeSource = computed(() => {
  if (showOriginal.value) return input.value?.source ?? '';
  return optimized.value?.markup ?? input.value?.source ?? '';
});

const sizeCache = new KeyValCache<string, number>(20);

/**
 * A signal of the compressed size of a text signal.
 *
 * With `holdWhileUpdating`, the previous size stays while a new one is worked
 * out, so quick changes just update the number. It's still cleared when the
 * format changes, since sizes in different formats can't be compared.
 */
function sizeOf(
  text: () => string | null,
  { holdWhileUpdating = false }: { holdWhileUpdating?: boolean } = {},
) {
  const size = signal<number | null>(null);
  let lastFormat: string | undefined;

  effect(() => {
    const value = text();
    const format = compression.value;
    const formatChanged = format !== lastFormat;
    lastFormat = format;
    if (value === null) {
      size.value = null;
      return;
    }

    const key = `${format}:${value}`;
    const cached = sizeCache.get(key);
    if (cached !== undefined) {
      size.value = cached;
      return;
    }
    if (formatChanged || !holdWhileUpdating) size.value = null;

    const controller = new AbortController();
    compressedSize(value, format, { signal: controller.signal })
      .then((result) => {
        sizeCache.set(key, result);
        size.value = result;
      })
      .catch((error) => {
        if (!isAbort(error)) console.error(error);
      });
    return () => controller.abort();
  });

  return size;
}

export const inputSize = sizeOf(() => input.value?.source ?? null);
// The output changes with every setting, so its size is held to avoid
// flicker. It's cleared with the output when a new input opens.
export const outputSize = sizeOf(() => optimized.value?.markup ?? null, {
  holdWhileUpdating: true,
});
