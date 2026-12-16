import { batch, computed, effect, signal, type Signal } from '@preact/signals';
import { hasNativeBrotli, type Compression } from '../compress';
import { defaultSnapshot, type SettingsSnapshot } from '../svgo/config';
import { pluginSchemas } from '../svgo/plugins';
import type { JSONValue } from '../svgo/schemaTypes';
import { diffFromDefaults, mergeWithDefaults } from './persist';

const STORAGE_KEY = 'svgomg-settings';

export interface PluginSettings {
  enabled: Signal<boolean>;
  params: Record<string, Signal<JSONValue>>;
}

const defaults = defaultSnapshot();

/** One signal per setting, so changing one only updates what uses it. */
export const globalSettings: Record<
  string,
  Signal<JSONValue>
> = Object.fromEntries(
  Object.entries(defaults.global).map(([name, value]) => [name, signal(value)]),
);

export const pluginSettings: Record<string, PluginSettings> =
  Object.fromEntries(
    pluginSchemas.map((schema) => {
      const plugin = defaults.plugins[schema.name];
      return [
        schema.name,
        {
          enabled: signal(plugin.enabled),
          params: Object.fromEntries(
            Object.entries(plugin.params).map(([name, value]) => [
              name,
              signal(value),
            ]),
          ),
        },
      ];
    }),
  );

/**
 * Brotli where CompressionStream can measure it. Elsewhere (Chrome, as of
 * December 2026) gzip, so the wasm brotli encoder (about 210kB) is only
 * downloaded if the user picks brotli.
 */
export const defaultCompression: Compression = hasNativeBrotli()
  ? 'brotli'
  : 'gzip';

export const compression = signal<Compression>(defaultCompression);

/**
 * How the preview parses the SVG: as inline <svg> in an HTML page, or as an
 * SVG file (<img>, CSS, opened directly). They differ, e.g. the HTML parser
 * only knows the xlink: prefix.
 */
export type PreviewMode = 'html' | 'xml';
export const defaultPreviewAs: PreviewMode = 'html';
export const previewAs = signal<PreviewMode>(defaultPreviewAs);

/** Not persisted: it's about the current image, not a preference. */
export const showOriginal = signal(false);

export const settingsSnapshot = computed<SettingsSnapshot>(() => ({
  global: Object.fromEntries(
    Object.entries(globalSettings).map(([name, s]) => [name, s.value]),
  ),
  plugins: Object.fromEntries(
    Object.entries(pluginSettings).map(([name, plugin]) => [
      name,
      {
        enabled: plugin.enabled.value,
        params: Object.fromEntries(
          Object.entries(plugin.params).map(([param, s]) => [param, s.value]),
        ),
      },
    ]),
  ),
}));

export function applySnapshot(snapshot: SettingsSnapshot): void {
  batch(() => {
    for (const [name, value] of Object.entries(snapshot.global)) {
      if (globalSettings[name]) globalSettings[name].value = value;
    }
    for (const [name, plugin] of Object.entries(snapshot.plugins)) {
      const target = pluginSettings[name];
      if (!target) continue;
      target.enabled.value = plugin.enabled;
      for (const [param, value] of Object.entries(plugin.params)) {
        if (target.params[param]) target.params[param].value = value;
      }
    }
  });
}

interface ResetUndo {
  snapshot: SettingsSnapshot;
  compression: Compression;
  previewAs: PreviewMode;
}

/**
 * Restores all defaults, including the compression used for sizes and how
 * the preview parses, and returns the previous settings for `undoReset`.
 */
export function resetAll(): ResetUndo {
  const previous = {
    snapshot: settingsSnapshot.peek(),
    compression: compression.peek(),
    previewAs: previewAs.peek(),
  };
  batch(() => {
    applySnapshot(defaultSnapshot());
    compression.value = defaultCompression;
    previewAs.value = defaultPreviewAs;
  });
  return previous;
}

export function undoReset(previous: ResetUndo): void {
  batch(() => {
    applySnapshot(previous.snapshot);
    compression.value = previous.compression;
    previewAs.value = previous.previewAs;
  });
}

/** Restores a plugin's params (not its enabled state) to the defaults. */
export function resetPluginParams(name: string): void {
  const pluginDefaults = defaults.plugins[name].params;
  batch(() => {
    for (const [param, s] of Object.entries(pluginSettings[name].params)) {
      s.value = pluginDefaults[param];
    }
  });
}

/** Whether any of a plugin's params differ from the defaults. */
export function pluginParamsModified(name: string): boolean {
  const pluginDefaults = defaults.plugins[name].params;
  return Object.entries(pluginSettings[name].params).some(
    ([param, s]) =>
      JSON.stringify(s.value) !== JSON.stringify(pluginDefaults[param]),
  );
}

// Persistence. The prerender has no localStorage, and uses the defaults.
if (typeof localStorage !== 'undefined') {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    applySnapshot(mergeWithDefaults(stored?.settings));
    if (['none', 'gzip', 'brotli'].includes(stored?.compression)) {
      compression.value = stored.compression;
    }
    if (['html', 'xml'].includes(stored?.previewAs)) {
      previewAs.value = stored.previewAs;
    }
  } catch {
    // Corrupt settings: carry on with the defaults.
  }

  effect(() => {
    const value = {
      settings: diffFromDefaults(settingsSnapshot.value),
      // Only stored if chosen, so it follows the browser's default otherwise.
      compression:
        compression.value === defaultCompression
          ? undefined
          : compression.value,
      previewAs:
        previewAs.value === defaultPreviewAs ? undefined : previewAs.value,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      // Storage may be full or blocked. Settings just won't persist.
    }
  });
}
