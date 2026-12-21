/**
 * Hand-written UI metadata for every SVGO builtin plugin.
 *
 * Defaults are taken from each plugin's source in `node_modules/svgo/plugins`.
 * `definePlugin` checks param names against SVGO's own types, so a typecheck
 * fails if SVGO adds, renames or removes a param.
 *
 * The order of `pluginSchemas` is the order plugins run in: preset-default
 * first, in preset order, then the rest in the order SVGO's docs list them.
 */
import type { PluginsParams } from 'svgo/browser';
import type {
  JSONValue,
  ParamSchema,
  ParamValues,
  PluginSchema,
} from './schemaTypes';

type PluginName = Exclude<keyof PluginsParams, 'preset-default'>;
type ParamName<Name extends PluginName> = keyof Required<PluginsParams[Name]> &
  string;

/**
 * Every param SVGO accepts must be listed in `params`, unless it's named in
 * `skippedParams` (e.g. function-only or redundant alias params).
 */
function definePlugin<
  const Name extends PluginName,
  const Skip extends ParamName<Name> = never,
>(
  schema: Omit<PluginSchema, 'name' | 'params'> & {
    name: Name;
    skippedParams?: Skip[];
    params: { [K in Exclude<ParamName<Name>, Skip>]: ParamSchema };
  },
): PluginSchema {
  const { skippedParams: _skipped, ...rest } = schema;
  return rest;
}

const regExpLiteral = /^\/(.*)\/([a-z]*)$/s;

/** Reads removeAttributesBySelector's rule rows. */
function selectorRules(value: JSONValue | undefined) {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const record = (row ?? {}) as Record<string, JSONValue>;
    return {
      selector: asString(record.selector).trim(),
      attributes: asString(record.attributes)
        .split(/[\s,]+/)
        .filter(Boolean),
    };
  });
}

/**
 * Turns `/pattern/flags` into a RegExp. Other strings are returned as-is.
 * Throws if the RegExp is invalid.
 */
export function parseRegExpString(value: string): string | RegExp {
  const match = regExpLiteral.exec(value);
  if (!match) return value;
  return new RegExp(match[1], match[2]);
}

/** Returns an error message if `value` looks like an invalid `/regexp/`. */
function regExpError(value: string): string | null {
  try {
    parseRegExpString(value);
    return null;
  } catch (error) {
    return `Invalid regular expression ${value}: ${(error as Error).message}`;
  }
}

function asString(value: JSONValue | undefined): string {
  return typeof value === 'string' ? value : '';
}

function asStringList(value: JSONValue | undefined): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Non-empty, trimmed entries from a string list. */
function nonEmptyStrings(value: JSONValue | undefined): string[] {
  return asStringList(value)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Parses `name`, `name=value` or `name="value"` into SVGO's
 * addAttributesToSVGElement format.
 */
function parseAttribute(item: string): string | Record<string, string> {
  const index = item.indexOf('=');
  if (index === -1) return item;
  const name = item.slice(0, index).trim();
  let value = item.slice(index + 1).trim();
  if (/^(["']).*\1$/s.test(value)) value = value.slice(1, -1);
  return { [name]: value };
}

const precision = {
  min: 0,
  max: 10,
  step: 1,
} as const;

/**
 * Plugins' `floatPrecision`. Unset, it inherits the default number precision
 * (see `inheritedValue` in config.ts).
 */
const inheritedPrecision = {
  type: 'number',
  label: 'Precision',
  description:
    'Number of decimal places to keep. Inherit uses the default number precision.',
  default: null,
  optional: true,
  ...precision,
} as const;

/** Plugins' `transformPrecision`, which inherits the default the same way. */
const inheritedTransformPrecision = {
  type: 'number',
  label: 'Transform precision',
  default: null,
  optional: true,
  // SVGO's default, used if the plugin is run without the global setting.
  autoValue: 5,
  ...precision,
} as const;

const presetDefaultPlugins: PluginSchema[] = [
  definePlugin({
    name: 'removeDoctype',
    title: 'Remove doctype',
    description: 'Removes the doctype declaration.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeXMLProcInst',
    title: 'Remove XML instructions',
    description: 'Removes XML processing instructions.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeComments',
    title: 'Remove comments',
    description: 'Removes comments.',
    inPresetDefault: true,
    params: {
      preservePatterns: {
        type: 'stringList',
        label: 'Preserve patterns',
        description:
          'Comments matching any of these regular expressions are kept. Use `pattern` or `/pattern/flags`. The default keeps comments starting with `!`, which are often licences.',
        default: ['/^!/'],
        placeholder: '/^!/',
      },
    },
    toSVGOParams: (values) => {
      const patterns = nonEmptyStrings(values.preservePatterns);
      return {
        preservePatterns:
          patterns.length === 0 ? false : patterns.map(parseRegExpString),
      };
    },
    validate: (values) => {
      for (const pattern of nonEmptyStrings(values.preservePatterns)) {
        const error = regExpError(pattern);
        if (error) return error;
      }
      return null;
    },
  }),
  definePlugin({
    name: 'removeDeprecatedAttrs',
    title: 'Remove deprecated attributes',
    description: 'Removes deprecated attributes.',
    inPresetDefault: true,
    params: {
      removeUnsafe: {
        type: 'boolean',
        label: 'Remove unsafe',
        description:
          'Also remove deprecated attributes that may still affect rendering, such as `xml:space`.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeMetadata',
    title: 'Remove `<metadata>`',
    description: 'Removes `<metadata>` elements.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeEditorsNSData',
    title: 'Remove editor data',
    description: 'Removes editor namespaces, elements and attributes.',
    inPresetDefault: true,
    params: {
      additionalNamespaces: {
        type: 'stringList',
        label: 'Additional namespaces',
        description:
          'Extra namespace URIs to treat as editor data, on top of the built-in list.',
        default: [],
        placeholder: 'http://example.com/editor-ns',
      },
    },
  }),
  definePlugin({
    name: 'cleanupAttrs',
    title: 'Clean up attribute whitespace',
    description:
      'Removes newlines, and leading, trailing and repeated spaces from attributes.',
    inPresetDefault: true,
    params: {
      newlines: {
        type: 'boolean',
        label: 'Newlines',
        description: 'Replace newlines with spaces.',
        default: true,
      },
      trim: {
        type: 'boolean',
        label: 'Trim',
        description: 'Remove leading and trailing whitespace.',
        default: true,
      },
      spaces: {
        type: 'boolean',
        label: 'Spaces',
        description: 'Collapse repeated spaces into one.',
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'mergeStyles',
    title: 'Merge styles',
    description: 'Merges multiple `<style>` elements into one.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'inlineStyles',
    title: 'Inline styles',
    description:
      'Moves styles from `<style>` elements into `style` attributes.',
    inPresetDefault: true,
    params: {
      onlyMatchedOnce: {
        type: 'boolean',
        label: 'Only matched once',
        description: 'Only inline selectors that match a single element.',
        default: true,
      },
      removeMatchedSelectors: {
        type: 'boolean',
        label: 'Remove matched selectors',
        description: 'Remove selectors from the stylesheet once inlined.',
        default: true,
      },
      useMqs: {
        type: 'stringList',
        label: 'Media queries',
        description: 'Media queries whose rules can also be inlined.',
        default: ['', 'screen'],
        placeholder: 'screen',
        emptyEntry: { label: 'Rules outside media queries' },
      },
      usePseudos: {
        type: 'stringList',
        label: 'Pseudo-classes',
        description:
          'Pseudo-classes and pseudo-elements whose rules can also be inlined.',
        default: [''],
        placeholder: ':hover',
        emptyEntry: { label: 'Rules without pseudo-classes' },
      },
    },
  }),
  definePlugin({
    name: 'minifyStyles',
    title: 'Minify styles',
    description: 'Minifies styles with CSSO, and removes unused styles.',
    inPresetDefault: true,
    params: {
      restructure: {
        type: 'boolean',
        label: 'Restructure',
        description: 'Merge and reorder rules for a smaller result.',
        default: true,
      },
      forceMediaMerge: {
        type: 'boolean',
        label: 'Force media merge',
        description:
          'Merge `@media` rules with the same query even when other rules are between them. Unsafe in general.',
        default: false,
      },
      comments: {
        type: 'enum',
        label: 'Comments',
        description: 'Which comments to keep.',
        default: true,
        options: [
          { value: true, label: 'Keep /*! comments' },
          { value: 'first-exclamation', label: 'Keep first /*! comment' },
          { value: false, label: 'Remove all' },
        ],
      },
      // SVGO also takes an object to configure tags, IDs and classes
      // separately, and to force it with scripts present. Not offered.
      usage: {
        type: 'boolean',
        label: 'Remove unused',
        description:
          "Remove styles for tags, IDs and classes the document doesn't use. Skipped if the document has scripts.",
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'cleanupIds',
    title: 'Clean up IDs',
    description: 'Removes unused IDs, and minifies used ones.',
    inPresetDefault: true,
    params: {
      remove: {
        type: 'boolean',
        label: 'Remove unused',
        default: true,
      },
      minify: {
        type: 'boolean',
        label: 'Minify',
        description: 'Shorten IDs that are referenced.',
        default: true,
      },
      preserve: {
        type: 'stringList',
        label: 'Preserve',
        description: 'IDs to leave untouched.',
        default: [],
        placeholder: 'element-id',
      },
      preservePrefixes: {
        type: 'stringList',
        label: 'Preserve prefixes',
        description: 'IDs starting with any of these are left untouched.',
        default: [],
        placeholder: 'icon-',
      },
      force: {
        type: 'boolean',
        label: 'Force',
        description:
          'Process IDs even if the document has scripts or styles, which might reference them.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeUselessDefs',
    title: 'Remove unused defs',
    description: 'Removes elements in `<defs>` that have no ID.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'cleanupNumericValues',
    title: 'Round/rewrite numbers',
    description:
      'Rounds numeric values to a fixed precision, and removes default `px` units.',
    inPresetDefault: true,
    params: {
      floatPrecision: {
        ...inheritedPrecision,
        autoValue: 3,
      },
      leadingZero: {
        type: 'boolean',
        label: 'Remove leading zero',
        description: 'Write `0.5` as `.5`.',
        default: true,
      },
      defaultPx: {
        type: 'boolean',
        label: 'Remove `px` units',
        description: "Remove `px` units, as they're the default.",
        default: true,
      },
      convertToPx: {
        type: 'boolean',
        label: 'Convert to `px`',
        description:
          'Convert absolute units such as `cm` and `pt` to `px`, when shorter.',
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'convertColors',
    title: 'Minify colours',
    description:
      'Converts colours to their shortest form, e.g. `rgb()` to `#rrggbb`, and `#rrggbb` to `#rgb`.',
    inPresetDefault: true,
    params: {
      currentColor: {
        type: 'string',
        label: 'Convert to `currentColor`',
        description:
          'Replace colours with `currentColor`. Enter `*` for every colour, a specific colour like `#000`, or `/pattern/flags`. Leave empty to disable.',
        default: '',
        placeholder: '/^#(000|fff)$/i',
      },
      names2hex: {
        type: 'boolean',
        label: 'Names to hex',
        description: 'Convert colour names to hex, e.g. `red` to `#ff0000`.',
        default: true,
      },
      rgb2hex: {
        type: 'boolean',
        label: 'RGB to hex',
        description: 'Convert `rgb()` to hex.',
        default: true,
      },
      convertCase: {
        type: 'enum',
        label: 'Case',
        description: 'Change the case of hex colours.',
        default: 'lower',
        options: [
          { value: 'lower', label: 'Lowercase' },
          { value: 'upper', label: 'Uppercase' },
          { value: false, label: 'Unchanged' },
        ],
      },
      shorthex: {
        type: 'boolean',
        label: 'Short hex',
        description: 'Convert `#aabbcc` to `#abc`.',
        default: true,
      },
      shortname: {
        type: 'boolean',
        label: 'Short names',
        description: "Use colour names where they're shorter than hex.",
        default: true,
      },
    },
    toSVGOParams: (values) => {
      const currentColor = asString(values.currentColor).trim();
      return {
        ...values,
        currentColor:
          currentColor === ''
            ? false
            : currentColor === '*'
              ? true
              : parseRegExpString(currentColor),
      };
    },
    validate: (values) => regExpError(asString(values.currentColor).trim()),
  }),
  definePlugin({
    name: 'removeUnknownsAndDefaults',
    title: 'Remove unknowns & defaults',
    description:
      'Removes unknown elements and attributes, and attributes set to their default value.',
    inPresetDefault: true,
    params: {
      unknownContent: {
        type: 'boolean',
        label: 'Unknown content',
        description: "Remove elements that aren't allowed where they are.",
        default: true,
      },
      unknownAttrs: {
        type: 'boolean',
        label: 'Unknown attributes',
        description: "Remove attributes that aren't valid on the element.",
        default: true,
      },
      defaultAttrs: {
        type: 'boolean',
        label: 'Default attributes',
        description: 'Remove attributes set to their default value.',
        default: true,
      },
      defaultMarkupDeclarations: {
        type: 'boolean',
        label: 'Default markup declarations',
        description:
          'Remove `standalone="no"` from the XML declaration, as it\'s the default.',
        default: true,
      },
      uselessOverrides: {
        type: 'boolean',
        label: 'Useless overrides',
        description:
          'Remove attributes that set the same value as the inherited one.',
        default: true,
      },
      keepDataAttrs: {
        type: 'boolean',
        label: 'Keep `data-*` attributes',
        default: true,
      },
      keepAriaAttrs: {
        type: 'boolean',
        label: 'Keep `aria-*` attributes',
        default: true,
      },
      keepRoleAttr: {
        type: 'boolean',
        label: 'Keep `role` attribute',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeNonInheritableGroupAttrs',
    title: 'Remove unneeded group attrs',
    description:
      "Removes presentation attributes from groups when they aren't inherited by children.",
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeUselessStrokeAndFill',
    title: 'Remove useless `stroke` & `fill`',
    description: 'Removes `stroke` and `fill` attributes that have no effect.',
    inPresetDefault: true,
    params: {
      stroke: {
        type: 'boolean',
        label: 'Stroke',
        description: 'Remove useless stroke attributes.',
        default: true,
      },
      fill: {
        type: 'boolean',
        label: 'Fill',
        description: 'Remove useless fill attributes.',
        default: true,
      },
      removeNone: {
        type: 'boolean',
        label: 'Remove invisible elements',
        description:
          'Remove elements that have both `fill` and `stroke` set to `none`.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'cleanupEnableBackground',
    title: 'Remove/tidy `enable-background`',
    description:
      'Removes or tidies the `enable-background` attribute where possible.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeHiddenElems',
    title: 'Remove hidden elements',
    description:
      'Removes hidden elements, such as those with zero size or missing required attributes.',
    inPresetDefault: true,
    params: {
      isHidden: {
        type: 'boolean',
        label: '`visibility="hidden"`',
        description:
          'Remove elements with `visibility="hidden"` (unless a child is visible).',
        default: true,
      },
      displayNone: {
        type: 'boolean',
        label: '`display="none"`',
        default: true,
      },
      opacity0: {
        type: 'boolean',
        label: '`opacity="0"`',
        default: true,
      },
      circleR0: {
        type: 'boolean',
        label: '`<circle>` with `r="0"`',
        default: true,
      },
      ellipseRX0: {
        type: 'boolean',
        label: '`<ellipse>` with `rx="0"`',
        default: true,
      },
      ellipseRY0: {
        type: 'boolean',
        label: '`<ellipse>` with `ry="0"`',
        default: true,
      },
      rectWidth0: {
        type: 'boolean',
        label: '`<rect>` with `width="0"`',
        default: true,
      },
      rectHeight0: {
        type: 'boolean',
        label: '`<rect>` with `height="0"`',
        default: true,
      },
      patternWidth0: {
        type: 'boolean',
        label: '`<pattern>` with `width="0"`',
        default: true,
      },
      patternHeight0: {
        type: 'boolean',
        label: '`<pattern>` with `height="0"`',
        default: true,
      },
      imageWidth0: {
        type: 'boolean',
        label: '`<image>` with `width="0"`',
        default: true,
      },
      imageHeight0: {
        type: 'boolean',
        label: '`<image>` with `height="0"`',
        default: true,
      },
      pathEmptyD: {
        type: 'boolean',
        label: '`<path>` with empty `d`',
        default: true,
      },
      polylineEmptyPoints: {
        type: 'boolean',
        label: '`<polyline>` with empty `points`',
        default: true,
      },
      polygonEmptyPoints: {
        type: 'boolean',
        label: '`<polygon>` with empty `points`',
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'removeEmptyText',
    title: 'Remove empty text',
    description: 'Removes empty text elements.',
    inPresetDefault: true,
    params: {
      text: {
        type: 'boolean',
        label: 'Empty `<text>`',
        default: true,
      },
      tspan: {
        type: 'boolean',
        label: 'Empty `<tspan>`',
        default: true,
      },
      tref: {
        type: 'boolean',
        label: '`<tref>` without a link',
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'convertShapeToPath',
    title: 'Shapes to (smaller) paths',
    description: "Converts basic shapes to paths, where that's smaller.",
    inPresetDefault: true,
    params: {
      convertArcs: {
        type: 'boolean',
        label: 'Convert circles & ellipses',
        description:
          'Also convert `<circle>` and `<ellipse>` to paths using arcs.',
        default: false,
      },
      // SVGO's default here is full precision, but the app always sets one.
      floatPrecision: inheritedPrecision,
    },
  }),
  definePlugin({
    name: 'convertEllipseToCircle',
    title: 'Convert non-eccentric `<ellipse>` to `<circle>`',
    description: 'Converts non-eccentric `<ellipse>` elements to `<circle>`.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'moveElemsAttrsToGroup',
    title: 'Move attrs to parent group',
    description:
      'Moves attributes that all children of a group share to the group.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'moveGroupAttrsToElems',
    title: 'Move group attrs to elements',
    description: 'Moves some group attributes to the elements inside it.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'collapseGroups',
    title: 'Collapse useless groups',
    description: 'Collapses groups that have no effect.',
    inPresetDefault: true,
    params: {},
  }),
  // convertPathData.floatPrecision also accepts `false` (no rounding), which
  // isn't offered here.
  definePlugin({
    name: 'convertPathData',
    title: 'Round/rewrite paths',
    description:
      'Optimises path data by writing it in a shorter form, and applying transforms.',
    inPresetDefault: true,
    params: {
      applyTransforms: {
        type: 'boolean',
        label: 'Apply transforms',
        description:
          'Apply `transform` attributes to the path data, where possible.',
        default: true,
      },
      applyTransformsStroked: {
        type: 'boolean',
        label: 'Apply transforms to stroked paths',
        description:
          'Also apply transforms to stroked paths, which can change the stroke width.',
        default: true,
      },
      makeArcs: {
        type: 'toggleGroup',
        label: 'Make arcs',
        description:
          "Convert curves to arcs where they're close enough. A curve must pass both limits.",
        // Off is `false`, which SVGO's types don't list, but it checks
        // `if (makeArcs)`.
        default: { threshold: 2.5, tolerance: 0.5 },
        fields: {
          threshold: {
            type: 'number',
            label: 'Threshold',
            description:
              'How far a curve can stray from an arc, as a multiple of the rounding error at the current precision.',
            default: 2.5,
            min: 0,
            max: 10,
            step: 0.5,
          },
          tolerance: {
            type: 'number',
            label: 'Tolerance',
            description:
              "How far a curve can stray from an arc, as a percentage of the arc's radius.",
            default: 0.5,
            min: 0,
            max: 5,
            step: 0.25,
          },
        },
      },
      straightCurves: {
        type: 'boolean',
        label: 'Straight curves',
        description: 'Convert curves that are straight lines into lines.',
        default: true,
      },
      convertToQ: {
        type: 'boolean',
        label: 'Convert to quadratic',
        description: 'Convert cubic curves to quadratic, where possible.',
        default: true,
      },
      lineShorthands: {
        type: 'boolean',
        label: 'Line shorthands',
        description: 'Use `H` and `V` for horizontal and vertical lines.',
        default: true,
      },
      convertToZ: {
        type: 'boolean',
        label: 'Convert to `Z`',
        description: 'Replace a final line back to the start with `Z`.',
        default: true,
      },
      curveSmoothShorthands: {
        type: 'boolean',
        label: 'Curve shorthands',
        description: 'Use `S` and `T` for smooth curves.',
        default: true,
      },
      floatPrecision: {
        ...inheritedPrecision,
        autoValue: 3,
      },
      transformPrecision: {
        ...inheritedTransformPrecision,
        description:
          'Decimal places used when applying transforms. Inherit uses the default transform precision.',
      },
      smartArcRounding: {
        type: 'boolean',
        label: 'Smart arc rounding',
        description:
          "Round arc radii further where it doesn't visibly change the arc.",
        default: true,
      },
      removeUseless: {
        type: 'boolean',
        label: 'Remove useless commands',
        description: "Remove commands that don't draw anything.",
        default: true,
      },
      collapseRepeated: {
        type: 'boolean',
        label: 'Collapse repeated',
        description: 'Merge repeated commands of the same type.',
        default: true,
      },
      utilizeAbsolute: {
        type: 'boolean',
        label: 'Use absolute commands',
        description: 'Use absolute coordinates where shorter than relative.',
        default: true,
      },
      leadingZero: {
        type: 'boolean',
        label: 'Remove leading zero',
        description: 'Write `0.5` as `.5`.',
        default: true,
      },
      negativeExtraSpace: {
        type: 'boolean',
        label: 'Remove space before negatives',
        description: 'Write `10 -5` as `10-5`.',
        default: true,
      },
      noSpaceAfterFlags: {
        type: 'boolean',
        label: 'No space after arc flags',
        description:
          'Remove spaces after arc flags. Smaller, but some renderers get it wrong.',
        default: false,
      },
      forceAbsolutePath: {
        type: 'boolean',
        label: 'Force absolute',
        description: 'Only use absolute coordinates.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'convertTransform',
    title: 'Round/rewrite transforms',
    description: 'Collapses multiple transforms into one, and optimises them.',
    inPresetDefault: true,
    params: {
      convertToShorts: {
        type: 'boolean',
        label: 'Convert to shorthands',
        description:
          'Convert matrices to shorter transforms such as `translate`.',
        default: true,
      },
      degPrecision: {
        type: 'number',
        label: 'Degree precision',
        description:
          'Decimal places for `rotate` and `skew` angles. Inherit works it out from the other precisions.',
        default: null,
        optional: true,
        ...precision,
      },
      floatPrecision: {
        ...inheritedPrecision,
        description:
          'Decimal places for `translate` values. Inherit uses the default number precision.',
        autoValue: 3,
      },
      transformPrecision: {
        ...inheritedTransformPrecision,
        description:
          'Decimal places for `scale` and `matrix` values. Inherit uses the default transform precision.',
      },
      matrixToTransform: {
        type: 'boolean',
        label: 'Matrix to transform',
        description: 'Convert matrices to simpler transforms, where possible.',
        default: true,
      },
      shortTranslate: {
        type: 'boolean',
        label: 'Short translate',
        description: 'Write `translate(10, 0)` as `translate(10)`.',
        default: true,
      },
      shortScale: {
        type: 'boolean',
        label: 'Short scale',
        description: 'Write `scale(2, 2)` as `scale(2)`.',
        default: true,
      },
      shortRotate: {
        type: 'boolean',
        label: 'Short rotate',
        description:
          'Merge `translate` + `rotate` + `translate` into `rotate(a, x, y)`.',
        default: true,
      },
      removeUseless: {
        type: 'boolean',
        label: 'Remove useless',
        description:
          'Remove transforms that do nothing, such as `translate(0)`.',
        default: true,
      },
      collapseIntoOne: {
        type: 'boolean',
        label: 'Collapse into one',
        description: 'Multiply multiple transforms into one.',
        default: true,
      },
      leadingZero: {
        type: 'boolean',
        label: 'Remove leading zero',
        description: 'Write `0.5` as `.5`.',
        default: true,
      },
      negativeExtraSpace: {
        type: 'boolean',
        label: 'Remove space before negatives',
        description: 'Write `10 -5` as `10-5`.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeEmptyAttrs',
    title: 'Remove empty attrs',
    description: 'Removes empty attributes.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeEmptyContainers',
    title: 'Remove empty containers',
    description: 'Removes empty container elements.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'mergePaths',
    title: 'Merge paths',
    description: 'Merges multiple paths into one, where possible.',
    inPresetDefault: true,
    params: {
      force: {
        type: 'boolean',
        label: 'Force',
        description:
          'Merge paths even if they overlap, which can change how they render.',
        default: false,
      },
      floatPrecision: {
        ...inheritedPrecision,
        autoValue: 3,
      },
      noSpaceAfterFlags: {
        type: 'boolean',
        label: 'No space after arc flags',
        description:
          'Remove spaces after arc flags. Smaller, but some renderers get it wrong.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeUnusedNS',
    title: 'Remove unused namespaces',
    description: 'Removes unused namespace declarations.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'sortAttrs',
    title: 'Sort attrs',
    description: 'Sorts element attributes for better compression.',
    inPresetDefault: true,
    params: {
      order: {
        type: 'stringList',
        label: 'Order',
        description:
          'Attributes to put first, in this order. Others are sorted alphabetically after them.',
        ordered: true,
        default: [
          'id',
          'width',
          'height',
          'x',
          'x1',
          'x2',
          'y',
          'y1',
          'y2',
          'cx',
          'cy',
          'r',
          'fill',
          'stroke',
          'marker',
          'd',
          'points',
        ],
        placeholder: 'id',
      },
      xmlnsOrder: {
        type: 'enum',
        label: 'Namespace order',
        description:
          'Whether `xmlns` attributes go first, or are sorted alphabetically with the rest.',
        default: 'front',
        // Short labels, so the segmented control leaves room for the text.
        options: [
          { value: 'front', label: 'First' },
          { value: 'alphabetical', label: 'A–Z' },
        ],
      },
    },
  }),
  definePlugin({
    name: 'sortDefsChildren',
    title: 'Sort children of `<defs>`',
    description: 'Sorts the children of `<defs>` for better compression.',
    inPresetDefault: true,
    params: {},
  }),
  definePlugin({
    name: 'removeDesc',
    title: 'Remove `<desc>`',
    description: 'Removes `<desc>` elements.',
    inPresetDefault: true,
    params: {
      removeAny: {
        type: 'boolean',
        label: 'Remove any',
        description:
          'Remove all `<desc>` elements. Otherwise only empty ones, and those generated by editors, are removed.',
        default: false,
      },
    },
  }),
];

const otherPlugins: PluginSchema[] = [
  // `attribute` (a single attribute) is skipped, since `attributes` covers it.
  definePlugin({
    name: 'addAttributesToSVGElement',
    title: 'Add attributes to `<svg>`',
    description: 'Adds attributes to the outer `<svg>` element.',
    inPresetDefault: false,
    skippedParams: ['attribute'],
    params: {
      attributes: {
        type: 'stringList',
        label: 'Attributes',
        description:
          'One per entry, as `name` or `name="value"`. Existing attributes aren\'t replaced.',
        default: [],
        placeholder: 'focusable="false"',
        ordered: true,
      },
    },
    toSVGOParams: (values) => ({
      attributes: nonEmptyStrings(values.attributes).map(parseAttribute),
    }),
    validate: (values) =>
      nonEmptyStrings(values.attributes).length === 0
        ? 'Add at least one attribute.'
        : null,
  }),
  // `className` (a single class) is skipped, since `classNames` covers it.
  // Function values for either aren't supported.
  definePlugin({
    name: 'addClassesToSVGElement',
    title: 'Add classes to `<svg>`',
    description: 'Adds class names to the outer `<svg>` element.',
    inPresetDefault: false,
    skippedParams: ['className'],
    params: {
      classNames: {
        type: 'stringList',
        label: 'Class names',
        default: [],
        placeholder: 'element-class',
        ordered: true,
      },
    },
    toSVGOParams: (values) => ({
      classNames: nonEmptyStrings(values.classNames),
    }),
    validate: (values) =>
      nonEmptyStrings(values.classNames).length === 0
        ? 'Add at least one class name.'
        : null,
  }),
  definePlugin({
    name: 'cleanupListOfValues',
    title: 'Round/rewrite number lists',
    description:
      'Rounds lists of numbers, such as `viewBox` and `points`, to a fixed precision.',
    inPresetDefault: false,
    params: {
      floatPrecision: {
        ...inheritedPrecision,
        autoValue: 3,
      },
      leadingZero: {
        type: 'boolean',
        label: 'Remove leading zero',
        description: 'Write `0.5` as `.5`.',
        default: true,
      },
      defaultPx: {
        type: 'boolean',
        label: 'Remove `px` units',
        description: "Remove `px` units, as they're the default.",
        default: true,
      },
      convertToPx: {
        type: 'boolean',
        label: 'Convert to `px`',
        description:
          'Convert absolute units such as `cm` and `pt` to `px`, when shorter.',
        default: true,
      },
    },
  }),
  definePlugin({
    name: 'convertOneStopGradients',
    title: 'Convert one-stop gradients',
    description: 'Converts gradients with a single stop to a plain colour.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'convertStyleToAttrs',
    title: 'Style to attributes',
    description: 'Converts style properties to presentation attributes.',
    inPresetDefault: false,
    params: {
      keepImportant: {
        type: 'boolean',
        label: 'Keep `!important`',
        description:
          "Leave `!important` declarations in the `style` attribute, since attributes can't express them.",
        default: false,
      },
    },
  }),
  // prefixIds.prefix also accepts a function, or `false` for no prefix, which
  // aren't offered here.
  definePlugin({
    name: 'prefixIds',
    title: 'Prefix IDs',
    description: 'Adds a prefix to IDs and class names.',
    inPresetDefault: false,
    params: {
      prefix: {
        type: 'string',
        label: 'Prefix',
        description:
          "Leave empty to use the file name, or `prefix` if there isn't one.",
        default: '',
        placeholder: 'my-icon',
      },
      delim: {
        type: 'string',
        label: 'Delimiter',
        description: 'Inserted between the prefix and the original name.',
        default: '__',
      },
      prefixIds: {
        type: 'boolean',
        label: 'Prefix IDs',
        default: true,
      },
      prefixClassNames: {
        type: 'boolean',
        label: 'Prefix class names',
        default: true,
      },
    },
  }),
  // `selector` and `attributes` (a single pair) are skipped, since
  // `selectors` covers them.
  definePlugin({
    name: 'removeAttributesBySelector',
    title: 'Remove attributes by selector',
    description: 'Removes attributes from elements that match a CSS selector.',
    inPresetDefault: false,
    skippedParams: ['selector', 'attributes'],
    params: {
      selectors: {
        type: 'objectList',
        label: 'Rules',
        description:
          'Each rule removes attributes (separated by spaces or commas) from elements matching its selector.',
        fields: {
          // In the order the description reads: remove these, from these.
          attributes: { label: 'Attributes', placeholder: 'attributes' },
          selector: { label: 'Selector', placeholder: 'selector' },
        },
        default: [],
      },
    },
    toSVGOParams: (values) => ({
      selectors: selectorRules(values.selectors).filter(
        (rule) => rule.selector && rule.attributes.length > 0,
      ),
    }),
    validate: (values) => {
      const rules = selectorRules(values.selectors);
      if (rules.some((rule) => rule.selector && rule.attributes.length === 0)) {
        return 'Each rule needs at least one attribute.';
      }
      if (rules.some((rule) => !rule.selector && rule.attributes.length > 0)) {
        return 'Each rule needs a selector.';
      }
      if (!rules.some((rule) => rule.selector)) {
        return 'Add a rule with a selector and attributes to remove.';
      }
      return null;
    },
  }),
  definePlugin({
    name: 'removeAttrs',
    title: 'Remove attributes',
    description: 'Removes the specified attributes.',
    inPresetDefault: false,
    params: {
      attrs: {
        type: 'stringList',
        label: 'Attributes',
        description:
          'Patterns of the form `[element:]attribute[:value]`. Each part is a regular expression, e.g. `fill`, `path:fill`, or `(fill|stroke)`.',
        default: [],
        placeholder: 'path:fill',
      },
      elemSeparator: {
        type: 'string',
        label: 'Separator',
        description: 'Separates the parts of each pattern.',
        default: ':',
      },
      preserveCurrentColor: {
        type: 'boolean',
        label: 'Preserve `currentColor`',
        description: "Don't remove `fill` or `stroke` set to `currentColor`.",
        default: false,
      },
    },
    toSVGOParams: (values) => ({
      ...values,
      elemSeparator: asString(values.elemSeparator) || ':',
      attrs: nonEmptyStrings(values.attrs),
    }),
    validate: (values) =>
      nonEmptyStrings(values.attrs).length === 0
        ? 'Add at least one attribute pattern.'
        : null,
  }),
  definePlugin({
    name: 'removeDimensions',
    title: 'Prefer `viewBox` to `width`/`height`',
    description:
      'Removes `width` and `height` when there\'s a `viewBox` (the opposite of "Remove `viewBox`").',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeElementsByAttr',
    title: 'Remove elements by ID or class',
    description: 'Removes elements with the given IDs or class names.',
    inPresetDefault: false,
    params: {
      id: {
        type: 'stringList',
        label: 'IDs',
        default: [],
        placeholder: 'element-id',
      },
      class: {
        type: 'stringList',
        label: 'Class names',
        default: [],
        placeholder: 'element-class',
      },
    },
    toSVGOParams: (values) => ({
      id: nonEmptyStrings(values.id),
      class: nonEmptyStrings(values.class),
    }),
    validate: (values) =>
      nonEmptyStrings(values.id).length === 0 &&
      nonEmptyStrings(values.class).length === 0
        ? 'Add at least one ID or class name.'
        : null,
  }),
  definePlugin({
    name: 'removeOffCanvasPaths',
    title: 'Remove out-of-bounds paths',
    description: 'Removes elements drawn outside the `viewBox`.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeRasterImages',
    title: 'Remove raster images',
    description: 'Removes raster images.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeScripts',
    title: 'Remove scripts',
    description:
      'Removes scripts, including event attributes and `javascript:` links.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeStyleElement',
    title: 'Remove style elements',
    description: 'Removes `<style>` elements.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeTitle',
    title: 'Remove `<title>`',
    description: 'Removes `<title>` elements.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeViewBox',
    title: 'Remove `viewBox`',
    description:
      'Removes the `viewBox` attribute where it matches `width` and `height`.',
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'removeXlink',
    title: 'Remove `xlink`',
    description:
      'Removes the `xlink` namespace, and replaces its attributes with SVG 2 equivalents where possible.',
    inPresetDefault: false,
    params: {
      includeLegacy: {
        type: 'boolean',
        label: 'Include legacy elements',
        description:
          'Also process elements that were deprecated or removed in SVG 2, such as `<cursor>` and `<filter>`. Browsers may not support `href` on them.',
        default: false,
      },
    },
  }),
  definePlugin({
    name: 'removeXMLNS',
    title: 'Remove `xmlns`',
    description:
      "Removes the `xmlns` attribute, which isn't needed for inline SVG.",
    inPresetDefault: false,
    params: {},
  }),
  definePlugin({
    name: 'reusePaths',
    title: 'Replace duplicate elements with links',
    description:
      'Finds paths with the same `d`, `fill` and `stroke`, and replaces them with `<use>` elements that reference a single definition.',
    inPresetDefault: false,
    params: {},
  }),
];

export const pluginSchemas: PluginSchema[] = [
  ...presetDefaultPlugins,
  ...otherPlugins,
];

export const pluginSchemaByName: Map<string, PluginSchema> = new Map(
  pluginSchemas.map((schema) => [schema.name, schema]),
);

export function defaultParamValues(schema: PluginSchema): ParamValues {
  const values: ParamValues = {};
  for (const [name, param] of Object.entries(schema.params)) {
    values[name] = structuredClone(param.default);
  }
  return values;
}

/**
 * Converts UI values into SVGO params, using the schema's `toSVGOParams` if it
 * has one. Otherwise values are passed through, leaving out `null`, and `''`
 * for string params.
 */
export function toSVGOParams(
  schema: PluginSchema,
  values: ParamValues,
): Record<string, unknown> {
  if (schema.toSVGOParams) return schema.toSVGOParams(values);

  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    if (value === '' && schema.params[name]?.type === 'string') continue;
    result[name] = value;
  }
  return result;
}
