/**
 * Describes SVGO's options in a way the UI can render and the worker can turn
 * back into an SVGO config.
 *
 * SVGO only describes plugin params as TypeScript types, so there's nothing
 * to read at runtime. The data in `plugins.ts` is hand-written, and checked
 * against SVGO's types and `builtinPlugins` by `plugins.test.ts`.
 *
 * Every value here is JSON-serialisable, because settings are persisted to
 * localStorage and posted to the SVGO worker.
 */

export type JSONValue =
  null | boolean | number | string | JSONValue[] | { [key: string]: JSONValue };

interface ParamBase {
  /** Short human-readable label. Defaults to the param name. */
  label?: string;
  /** One or two sentences of help text, in plain British English. */
  description?: string;
}

export interface BooleanParam extends ParamBase {
  type: 'boolean';
  default: boolean;
}

export interface NumberParam extends ParamBase {
  type: 'number';
  /**
   * `null` means "not set", so the param is left out of the SVGO config and
   * SVGO's own default applies. Only allowed if `optional` is true.
   */
  default: number | null;
  optional?: boolean;
  /** What applies while it's unset, if known. Shown, dimmed, on Auto. */
  autoValue?: number;
  min?: number;
  max?: number;
  step?: number;
}

export interface EnumParam extends ParamBase {
  type: 'enum';
  default: string | number | boolean;
  options: { value: string | number | boolean; label: string }[];
}

export interface StringParam extends ParamBase {
  type: 'string';
  /** An empty string means "not set", so the param is left out. */
  default: string;
  placeholder?: string;
}

export interface StringListParam extends ParamBase {
  type: 'stringList';
  default: string[];
  placeholder?: string;
  /**
   * For lists where an empty string has a meaning (e.g. "rules outside any
   * media query"). The UI shows it as a switch with this label, separate
   * from the list.
   */
  emptyEntry?: { label: string };
  /** Whether order matters, so entries can be reordered. */
  ordered?: boolean;
}

/**
 * A list of records with string fields, e.g. selector/attribute pairs. Edited
 * as rows with one input per field.
 */
export interface ObjectListParam extends ParamBase {
  type: 'objectList';
  fields: Record<string, { label: string; placeholder?: string }>;
  default: Record<string, string>[];
  ordered?: boolean;
}

/**
 * A feature that can be switched off (`false`), or on with some numeric
 * settings, like convertPathData's `makeArcs`. Shown as a switch that
 * reveals a field for each setting.
 */
export interface ToggleGroupParam extends ParamBase {
  type: 'toggleGroup';
  fields: Record<string, NumberParam & { default: number }>;
  default: Record<string, number> | false;
}

/**
 * Free-form JSON, for params with nested structures that don't deserve a
 * dedicated UI (e.g. `removeAttributesBySelector.selectors`). The audience is
 * developers, so a JSON field is acceptable.
 */
export interface JSONParam extends ParamBase {
  type: 'json';
  default: JSONValue;
  placeholder?: string;
}

export type ParamSchema =
  | BooleanParam
  | NumberParam
  | EnumParam
  | StringParam
  | StringListParam
  | ObjectListParam
  | ToggleGroupParam
  | JSONParam;

export type ParamValues = Record<string, JSONValue>;

export interface PluginSchema {
  /** SVGO's plugin name, e.g. `convertColors`. */
  name: string;
  /** Human-readable title for the UI, e.g. "Convert colors". */
  title: string;
  /** From SVGO's `description` export, tidied into a sentence. */
  description: string;
  /** Whether it's part of SVGO's preset-default. */
  inPresetDefault: boolean;
  params: Record<string, ParamSchema>;
  /**
   * Converts UI values into SVGO params. Defaults to passing values through,
   * leaving out "not set" values (`null`, and `''` for string params).
   *
   * Runs in the SVGO worker, which imports this module, so it may return
   * non-JSON values such as RegExps.
   */
  toSVGOParams?: (values: ParamValues) => Record<string, unknown>;
  /**
   * For plugins that do nothing (or throw) without certain params. Returns an
   * explanation if the plugin can't be enabled with these values, otherwise
   * null.
   */
  validate?: (values: ParamValues) => string | null;
}
