import { defaultSnapshot, type SettingsSnapshot } from '../svgo/config';
import { globalSchema } from '../svgo/globalOptions';
import { pluginSchemaByName } from '../svgo/plugins';
import type { JSONValue, ParamSchema } from '../svgo/schemaTypes';

/** Only what differs from the defaults, so new SVGO defaults reach users. */
export interface StoredSettings {
  global?: Record<string, JSONValue>;
  plugins?: Record<
    string,
    { enabled?: boolean; params?: Record<string, JSONValue> }
  >;
}

const same = (a: JSONValue, b: JSONValue) =>
  JSON.stringify(a) === JSON.stringify(b);

export function diffFromDefaults(snapshot: SettingsSnapshot): StoredSettings {
  const defaults = defaultSnapshot();
  const stored: StoredSettings = {};

  for (const [name, value] of Object.entries(snapshot.global)) {
    if (same(value, defaults.global[name])) continue;
    (stored.global ??= {})[name] = value;
  }

  for (const [name, plugin] of Object.entries(snapshot.plugins)) {
    const pluginDefaults = defaults.plugins[name];
    const entry: NonNullable<StoredSettings['plugins']>[string] = {};
    if (plugin.enabled !== pluginDefaults.enabled) {
      entry.enabled = plugin.enabled;
    }
    for (const [param, value] of Object.entries(plugin.params)) {
      if (same(value, pluginDefaults.params[param])) continue;
      (entry.params ??= {})[param] = value;
    }
    if (Object.keys(entry).length > 0) (stored.plugins ??= {})[name] = entry;
  }

  return stored;
}

/** Whether a stored value still fits the schema, which may have changed. */
function isValid(schema: ParamSchema, value: unknown): value is JSONValue {
  switch (schema.type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return (
        (value === null && schema.optional === true) ||
        (typeof value === 'number' && Number.isFinite(value))
      );
    case 'enum':
      return schema.options.some((option) => option.value === value);
    case 'string':
      return typeof value === 'string';
    case 'stringList':
      return Array.isArray(value) && value.every((v) => typeof v === 'string');
    case 'objectList':
      return (
        Array.isArray(value) &&
        value.every(
          (item) =>
            item !== null &&
            typeof item === 'object' &&
            !Array.isArray(item) &&
            Object.values(item).every((v) => typeof v === 'string'),
        )
      );
    case 'toggleGroup':
      return (
        value === false ||
        (value !== null &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          Object.keys(schema.fields).every((field) =>
            Number.isFinite((value as Record<string, unknown>)[field]),
          ))
      );
    case 'json':
      return value !== undefined;
  }
}

/**
 * Applies stored settings over the defaults. Anything unknown or invalid,
 * e.g. from an older SVGO, is dropped rather than breaking the app.
 */
export function mergeWithDefaults(stored: unknown): SettingsSnapshot {
  const snapshot = defaultSnapshot();
  if (!stored || typeof stored !== 'object') return snapshot;
  const { global, plugins } = stored as StoredSettings;

  for (const [name, value] of Object.entries(global ?? {})) {
    const schema = globalSchema[name as keyof typeof globalSchema] as
      ParamSchema | undefined;
    if (schema && isValid(schema, value)) snapshot.global[name] = value;
  }

  for (const [name, entry] of Object.entries(plugins ?? {})) {
    const schema = pluginSchemaByName.get(name);
    if (!schema || !entry || typeof entry !== 'object') continue;
    const target = snapshot.plugins[name];
    if (typeof entry.enabled === 'boolean') target.enabled = entry.enabled;
    for (const [param, value] of Object.entries(entry.params ?? {})) {
      const paramSchema = schema.params[param];
      if (paramSchema && isValid(paramSchema, value)) {
        target.params[param] = value;
      }
    }
  }

  return snapshot;
}
