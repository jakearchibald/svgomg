import type { Config, PluginConfig } from 'svgo/browser';
import { globalSchema } from './globalOptions';
import { defaultParamValues, pluginSchemas, toSVGOParams } from './plugins';
import type { ParamValues, PluginSchema } from './schemaTypes';

/**
 * Everything the user can set, as plain JSON. This is what's persisted, and
 * what's posted to the SVGO worker.
 */
export interface SettingsSnapshot {
  global: ParamValues;
  plugins: Record<string, { enabled: boolean; params: ParamValues }>;
}

export function defaultSnapshot(): SettingsSnapshot {
  return {
    global: Object.fromEntries(
      Object.entries(globalSchema).map(([name, schema]) => [
        name,
        schema.default,
      ]),
    ),
    plugins: Object.fromEntries(
      pluginSchemas.map((schema) => [
        schema.name,
        {
          enabled: schema.inPresetDefault,
          params: defaultParamValues(schema),
        },
      ]),
    ),
  };
}

/** Plugins that are switched on, and valid with their current params. */
export function activePlugins(snapshot: SettingsSnapshot) {
  return pluginSchemas.filter((schema) => {
    const settings = snapshot.plugins[schema.name];
    if (!settings?.enabled) return false;
    return !schema.validate?.(settings.params);
  });
}

/**
 * The value a plugin param inherits from a global setting while it's unset,
 * or null if it doesn't inherit.
 *
 * These are defaults, unlike SVGO's top-level `floatPrecision`, which
 * overrides every plugin's own value. SVGO has no top-level transform
 * precision.
 */
export function inheritedValue(
  pluginName: string,
  param: string,
  global: ParamValues,
): number | null {
  if (param === 'floatPrecision') {
    const precision = global.floatPrecision as number;
    // As in 1.x: 0 almost always breaks images in cleanupNumericValues, so it
    // gets 1 instead. Setting 0 on the plugin itself still gives 0.
    return pluginName === 'cleanupNumericValues' && precision === 0
      ? 1
      : precision;
  }
  if (param === 'transformPrecision') {
    return global.transformPrecision as number;
  }
  return null;
}

/** Fills in unset params that inherit from a global setting. */
function withInherited(
  schema: PluginSchema,
  values: ParamValues,
  global: ParamValues,
): ParamValues {
  const result = { ...values };
  for (const param of Object.keys(schema.params)) {
    if (result[param] !== null) continue;
    const value = inheritedValue(schema.name, param, global);
    if (value !== null) result[param] = value;
  }
  return result;
}

function js2svg(global: ParamValues) {
  return {
    pretty: global.pretty as boolean,
    // Not configurable: 2 spaces, as in 1.x (SVGO's default is 4).
    indent: 2,
    useShortTags: global.useShortTags as boolean,
  };
}

/** Builds the config passed to SVGO's `optimize`. */
export function buildSVGOConfig(snapshot: SettingsSnapshot): Config {
  const { global } = snapshot;

  const plugins = activePlugins(snapshot).map(
    (schema) =>
      ({
        name: schema.name,
        params: toSVGOParams(
          schema,
          withInherited(schema, snapshot.plugins[schema.name].params, global),
        ),
      }) as PluginConfig,
  );

  return {
    multipass: global.multipass as boolean,
    js2svg: js2svg(global),
    plugins,
  };
}

/** Serialises a value as JS source, including RegExps. */
function toJS(value: unknown, indent: string): string {
  if (value instanceof RegExp) return value.toString();
  if (typeof value === 'string') {
    // JSON escapes everything that can't appear raw in a string literal
    // (newlines and other control characters). Then it's converted to single
    // quotes, to match Prettier's style. A `"` in JSON output is always
    // escaped, so `\"` is always an escaped quote.
    const body = JSON.stringify(value)
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/'/g, "\\'");
    return `'${body}'`;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const inner = indent + '  ';
    return `[\n${value.map((v) => inner + toJS(v, inner)).join(',\n')},\n${indent}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    const inner = indent + '  ';
    const key = (k: string) =>
      /^[a-zA-Z_$][\w$]*$/.test(k) ? k : toJS(k, inner);
    return `{\n${entries.map(([k, v]) => `${inner}${key(k)}: ${toJS(v, inner)}`).join(',\n')},\n${indent}}`;
  }
  return String(value);
}

/** Default values, with unset ones replaced by what SVGO uses, if known. */
function svgoDefaultValues(schema: PluginSchema): ParamValues {
  const values = defaultParamValues(schema);
  for (const [name, param] of Object.entries(schema.params)) {
    if (param.type === 'number' && values[name] === null) {
      values[name] = param.autoValue ?? null;
    }
  }
  return values;
}

/** Comparable form of SVGO params, since RegExps don't survive JSON. */
const comparable = (value: unknown): string =>
  JSON.stringify(value, (_, v) => (v instanceof RegExp ? `RegExp:${v}` : v));

/**
 * Generates an svgo.config.mjs equivalent to the settings. It uses
 * preset-default with overrides where possible, and only includes values
 * that differ from SVGO's defaults, so it reads like a hand-written config.
 */
export function buildConfigFile(snapshot: SettingsSnapshot): string {
  const { global } = snapshot;
  const activeSchemas = activePlugins(snapshot);
  const active = new Set(activeSchemas.map((s) => s.name));
  const overrides: Record<string, unknown> = {};
  const plugins: unknown[] = [];

  // SVGO's top-level floatPrecision overrides every plugin's, so it can only
  // stand in for the default if every active plugin ends up with that value.
  const precision = global.floatPrecision as number;
  const precisionPlugins = activeSchemas.filter(
    (schema) => 'floatPrecision' in schema.params,
  );
  const topLevelPrecision = precisionPlugins.every(
    (schema) =>
      withInherited(schema, snapshot.plugins[schema.name].params, global)
        .floatPrecision === precision,
  );

  const changedParams = (name: string) => {
    const schema = pluginSchemas.find((s) => s.name === name)!;
    const values = withInherited(schema, snapshot.plugins[name].params, global);
    // Left to the top-level option.
    if (topLevelPrecision && 'floatPrecision' in values) {
      values.floatPrecision = null;
    }
    const params = toSVGOParams(schema, values);
    const defaults = toSVGOParams(schema, svgoDefaultValues(schema));
    const changed = Object.fromEntries(
      Object.entries(params).filter(
        ([key, value]) => comparable(value) !== comparable(defaults[key]),
      ),
    );
    return Object.keys(changed).length > 0 ? changed : null;
  };

  for (const schema of pluginSchemas) {
    if (!schema.inPresetDefault) continue;
    if (!active.has(schema.name)) overrides[schema.name] = false;
    else {
      const params = changedParams(schema.name);
      if (params) overrides[schema.name] = params;
    }
  }

  plugins.push(
    Object.keys(overrides).length > 0
      ? { name: 'preset-default', params: { overrides } }
      : 'preset-default',
  );

  for (const schema of pluginSchemas) {
    if (schema.inPresetDefault || !active.has(schema.name)) continue;
    const params = changedParams(schema.name);
    plugins.push(params ? { name: schema.name, params } : schema.name);
  }

  const config: Record<string, unknown> = {};
  if (global.multipass) config.multipass = true;
  // Only needed if it changes something, e.g. convertShapeToPath, which
  // doesn't round by default.
  if (
    topLevelPrecision &&
    precisionPlugins.some(
      (schema) => svgoDefaultValues(schema).floatPrecision !== precision,
    )
  ) {
    config.floatPrecision = precision;
  }

  const js2svgDefaults = {
    pretty: false,
    indent: 4,
    useShortTags: true,
  };
  const js2svgValues = js2svg(global);
  const js2svgChanged = Object.fromEntries(
    Object.entries(js2svgValues).filter(
      ([key, value]) =>
        value !== js2svgDefaults[key as keyof typeof js2svgDefaults] &&
        // Indent only matters when prettifying.
        (key !== 'indent' || js2svgValues.pretty),
    ),
  );
  if (Object.keys(js2svgChanged).length > 0) config.js2svg = js2svgChanged;
  config.plugins = plugins;

  return `/** @type {import('svgo').Config} */\nexport default ${toJS(config, '')};\n`;
}
