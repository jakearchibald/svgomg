import { test, expect, vi, afterEach } from 'vitest';
import { builtinPlugins, optimize } from 'svgo/browser';
import type { PluginConfig } from 'svgo/browser';
import {
  defaultParamValues,
  pluginSchemaByName,
  pluginSchemas,
  toSVGOParams,
} from './plugins';
import { globalSchema } from './globalOptions';
import type { ParamSchema, ParamValues, PluginSchema } from './schemaTypes';

// The order of preset-default in SVGO 4.1
// (node_modules/svgo/plugins/preset-default.js).
const presetDefaultOrder = [
  'removeDoctype',
  'removeXMLProcInst',
  'removeComments',
  'removeDeprecatedAttrs',
  'removeMetadata',
  'removeEditorsNSData',
  'cleanupAttrs',
  'mergeStyles',
  'inlineStyles',
  'minifyStyles',
  'cleanupIds',
  'removeUselessDefs',
  'cleanupNumericValues',
  'convertColors',
  'removeUnknownsAndDefaults',
  'removeNonInheritableGroupAttrs',
  'removeUselessStrokeAndFill',
  'cleanupEnableBackground',
  'removeHiddenElems',
  'removeEmptyText',
  'convertShapeToPath',
  'convertEllipseToCircle',
  'moveElemsAttrsToGroup',
  'moveGroupAttrsToElems',
  'collapseGroups',
  'convertPathData',
  'convertTransform',
  'removeEmptyAttrs',
  'removeEmptyContainers',
  'mergePaths',
  'removeUnusedNS',
  'sortAttrs',
  'sortDefsChildren',
  'removeDesc',
];

const sampleSVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<!-- A comment -->
<!--! A licence -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="100px" height="100px" viewBox="0 0 100 100" enable-background="new 0 0 100 100" inkscape:version="1.0">
  <title>Sample</title>
  <desc>Created with Sketch.</desc>
  <metadata><foo/></metadata>
  <style>.a { fill: red; } @media screen { .b { stroke: blue; } }</style>
  <style>#c { opacity: 0.5 }</style>
  <defs>
    <linearGradient id="grad"><stop offset="0" stop-color="#ff0000"/></linearGradient>
    <path d="M0 0"/>
  </defs>
  <g fill="#FF0000" stroke="none">
    <g>
      <rect class="a" x="10.123456" y="10" width="20" height="20" transform="translate(10 0) scale(2 2)"/>
      <ellipse cx="50" cy="50" rx="10" ry="10" fill="rgb(0, 0, 255)"/>
      <circle cx="0" cy="0" r="0"/>
      <path id="c" d="M 10 10 L 20 10 L 20 20 L 10 20 Z" style="fill: blue; stroke: black !important"/>
      <path d="M 10 10 L 20 10 L 20 20 L 10 20 Z" fill="url(#grad)"/>
      <polygon points="0.5000 0.5, 10 10, 20 0"/>
      <text> </text>
      <use xlink:href="#c" x="200" y="200"/>
      <image width="10" height="10" xlink:href="data:image/png;base64,AAAA"/>
    </g>
    <g/>
  </g>
  <script>alert(1)</script>
</svg>`;

/** Plausible values for plugins that need params to do anything. */
const requiredParamExamples: Record<string, ParamValues> = {
  addAttributesToSVGElement: {
    attributes: ['focusable="false"', 'data-foo=bar', 'aria-hidden'],
  },
  addClassesToSVGElement: { classNames: ['icon', 'big'] },
  removeAttributesBySelector: {
    selectors: [
      { selector: 'rect', attributes: 'x, y' },
      { selector: "[fill='#FF0000']", attributes: 'fill' },
      // Empty rows, e.g. one just added in the UI, are ignored.
      { selector: '', attributes: '' },
    ],
  },
  removeAttrs: { attrs: ['path:fill', '(stroke|class)'] },
  removeElementsByAttr: { id: ['c'], class: ['a'] },
};

function runPlugin(schema: PluginSchema, values: ParamValues): string {
  const plugin = {
    name: schema.name,
    params: toSVGOParams(schema, values),
  } as PluginConfig;
  return optimize(sampleSVG, { path: 'sample.svg', plugins: [plugin] }).data;
}

afterEach(() => {
  vi.restoreAllMocks();
});

test('every builtin plugin has exactly one schema, and there are no extras', () => {
  const builtinNames = builtinPlugins
    .map((plugin) => plugin.name)
    .filter((name) => name !== 'preset-default')
    .sort();
  const schemaNames = pluginSchemas.map((schema) => schema.name).sort();
  expect(schemaNames).toEqual(builtinNames);
  expect(new Set(schemaNames).size).toBe(schemaNames.length);
  expect(pluginSchemaByName.size).toBe(pluginSchemas.length);
});

test('preset-default plugins come first, in preset order', () => {
  expect(
    pluginSchemas.slice(0, presetDefaultOrder.length).map((s) => s.name),
  ).toEqual(presetDefaultOrder);
});

test('inPresetDefault is accurate', () => {
  for (const schema of pluginSchemas) {
    expect(schema.inPresetDefault, schema.name).toBe(
      presetDefaultOrder.includes(schema.name),
    );
  }
  expect(pluginSchemaByName.get('removeViewBox')!.inPresetDefault).toBe(false);
  expect(pluginSchemaByName.get('removeTitle')!.inPresetDefault).toBe(false);
});

test('defaults are valid for their type', () => {
  for (const schema of pluginSchemas) {
    expect(schema.title, schema.name).toBeTruthy();
    expect(schema.description, schema.name).toMatch(/^[A-Z].*\.$/);

    for (const [name, param] of Object.entries(schema.params)) {
      const id = `${schema.name}.${name}`;
      switch (param.type) {
        case 'boolean':
          expect(typeof param.default, id).toBe('boolean');
          break;
        case 'number':
          if (param.default === null) {
            expect(param.optional, id).toBe(true);
          } else {
            expect(typeof param.default, id).toBe('number');
            if (param.min !== undefined) {
              expect(param.default, id).toBeGreaterThanOrEqual(param.min);
            }
            if (param.max !== undefined) {
              expect(param.default, id).toBeLessThanOrEqual(param.max);
            }
          }
          break;
        case 'enum':
          expect(
            param.options.map((option) => option.value),
            id,
          ).toContain(param.default);
          break;
        case 'string':
          expect(typeof param.default, id).toBe('string');
          break;
        case 'stringList':
          expect(Array.isArray(param.default), id).toBe(true);
          for (const item of param.default) {
            expect(typeof item, id).toBe('string');
          }
          break;
        case 'toggleGroup':
          if (param.default !== false) {
            for (const [field, schema] of Object.entries(param.fields)) {
              expect(param.default[field], `${id}.${field}`).toBe(
                schema.default,
              );
            }
          }
          break;
        case 'json':
          expect(() => JSON.stringify(param.default), id).not.toThrow();
          break;
      }
    }
  }
});

test('validate rejects defaults only for plugins that need params', () => {
  const needsParams = pluginSchemas
    .filter((schema) => schema.validate?.(defaultParamValues(schema)) != null)
    .map((schema) => schema.name)
    .sort();
  expect(needsParams).toEqual(Object.keys(requiredParamExamples).sort());

  for (const [name, values] of Object.entries(requiredParamExamples)) {
    const schema = pluginSchemaByName.get(name)!;
    expect(
      schema.validate!({ ...defaultParamValues(schema), ...values }),
      name,
    ).toBe(null);
  }
});

test('every plugin runs with its default values without errors', () => {
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');

  for (const schema of pluginSchemas) {
    const values = {
      ...defaultParamValues(schema),
      ...requiredParamExamples[schema.name],
    };
    expect(schema.validate?.(values) ?? null, schema.name).toBe(null);
    expect(() => runPlugin(schema, values), schema.name).not.toThrow();
  }

  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

test('plugins with required params actually do something', () => {
  for (const [name, values] of Object.entries(requiredParamExamples)) {
    const schema = pluginSchemaByName.get(name)!;
    const output = runPlugin(schema, {
      ...defaultParamValues(schema),
      ...values,
    });
    const unchanged = optimize(sampleSVG, { plugins: [] }).data;
    expect(output, name).not.toBe(unchanged);
  }
});

test('default values behave the same as SVGO with no params', () => {
  for (const schema of pluginSchemas) {
    if (schema.validate?.(defaultParamValues(schema))) continue;
    const withDefaults = runPlugin(schema, defaultParamValues(schema));
    const withoutParams = optimize(sampleSVG, {
      path: 'sample.svg',
      plugins: [schema.name as PluginConfig],
    }).data;
    expect(withDefaults, schema.name).toBe(withoutParams);
  }
});

test('default values convert to SVGO defaults', () => {
  const svgoParams = (name: string) => {
    const schema = pluginSchemaByName.get(name)!;
    return toSVGOParams(schema, defaultParamValues(schema));
  };

  // From the destructuring defaults in node_modules/svgo/plugins/*.js
  expect(svgoParams('removeComments')).toEqual({ preservePatterns: [/^!/] });
  expect(svgoParams('convertColors')).toEqual({
    currentColor: false,
    names2hex: true,
    rgb2hex: true,
    convertCase: 'lower',
    shorthex: true,
    shortname: true,
  });
  expect(svgoParams('convertPathData')).toEqual({
    applyTransforms: true,
    applyTransformsStroked: true,
    makeArcs: { threshold: 2.5, tolerance: 0.5 },
    straightCurves: true,
    convertToQ: true,
    lineShorthands: true,
    convertToZ: true,
    curveSmoothShorthands: true,
    smartArcRounding: true,
    removeUseless: true,
    collapseRepeated: true,
    utilizeAbsolute: true,
    leadingZero: true,
    negativeExtraSpace: true,
    noSpaceAfterFlags: false,
    forceAbsolutePath: false,
  });
  // Precisions are unset by default, and inherit the global settings.
  for (const param of [
    'degPrecision',
    'floatPrecision',
    'transformPrecision',
  ]) {
    expect(svgoParams('convertTransform')).not.toHaveProperty(param);
  }
  expect(svgoParams('convertTransform')).toMatchObject({
    negativeExtraSpace: false,
  });
  expect(svgoParams('convertShapeToPath')).toEqual({ convertArcs: false });
  expect(svgoParams('prefixIds')).toEqual({
    delim: '__',
    prefixIds: true,
    prefixClassNames: true,
  });
  expect(svgoParams('inlineStyles')).toEqual({
    onlyMatchedOnce: true,
    removeMatchedSelectors: true,
    useMqs: ['', 'screen'],
    usePseudos: [''],
  });
  expect(svgoParams('removeAttrs')).toEqual({
    attrs: [],
    elemSeparator: ':',
    preserveCurrentColor: false,
  });
});

test('custom conversions', () => {
  const convertColors = pluginSchemaByName.get('convertColors')!;
  const colorParams = (currentColor: string) =>
    toSVGOParams(convertColors, {
      ...defaultParamValues(convertColors),
      currentColor,
    }).currentColor;
  expect(colorParams('*')).toBe(true);
  expect(colorParams('#000')).toBe('#000');
  expect(colorParams('/^#f00$/i')).toEqual(/^#f00$/i);
  expect(
    convertColors.validate!({
      ...defaultParamValues(convertColors),
      currentColor: '/(/',
    }),
  ).toMatch(/Invalid regular expression/);

  const removeComments = pluginSchemaByName.get('removeComments')!;
  expect(
    toSVGOParams(removeComments, { preservePatterns: [] }).preservePatterns,
  ).toBe(false);
  expect(
    toSVGOParams(removeComments, { preservePatterns: ['^keep', '/x/g'] })
      .preservePatterns,
  ).toEqual(['^keep', /x/g]);

  const addAttributes = pluginSchemaByName.get('addAttributesToSVGElement')!;
  expect(
    toSVGOParams(
      addAttributes,
      requiredParamExamples.addAttributesToSVGElement,
    ),
  ).toEqual({
    attributes: [{ focusable: 'false' }, { 'data-foo': 'bar' }, 'aria-hidden'],
  });

  const removeBySelector = pluginSchemaByName.get(
    'removeAttributesBySelector',
  )!;
  expect(
    toSVGOParams(
      removeBySelector,
      requiredParamExamples.removeAttributesBySelector,
    ),
  ).toEqual({
    selectors: [
      { selector: 'rect', attributes: ['x', 'y'] },
      { selector: "[fill='#FF0000']", attributes: ['fill'] },
    ],
  });
});

test('autoValue is what SVGO uses while a param is unset', () => {
  for (const schema of pluginSchemas) {
    if (schema.validate?.(defaultParamValues(schema))) continue;
    for (const [name, param] of Object.entries(schema.params)) {
      if (param.type !== 'number' || param.autoValue === undefined) continue;
      expect(
        runPlugin(schema, {
          ...defaultParamValues(schema),
          [name]: param.autoValue,
        }),
        `${schema.name}.${name}`,
      ).toBe(runPlugin(schema, defaultParamValues(schema)));
    }
  }
});

test('code markers in UI text are balanced, and only where supported', () => {
  // Titles, param labels and descriptions mark code with backticks (rendered
  // by Prose). An unmatched one would mark the rest of the text as code.
  const balanced = (text: string | undefined, id: string) =>
    expect((text ?? '').split('`').length % 2, `${id}: ${text}`).toBe(1);
  // Option and field labels are used as plain text (in <option>,
  // placeholders and accessible names), so they can't contain markers.
  const plain = (text: string | undefined, id: string) =>
    expect(text ?? '', id).not.toContain('`');
  const checkParam = (param: ParamSchema, id: string) => {
    balanced(param.label, id);
    balanced(param.description, id);
    if ('emptyEntry' in param) balanced(param.emptyEntry?.label, id);
    if ('options' in param) {
      for (const option of param.options) plain(option.label, id);
    }
    if ('fields' in param) {
      for (const field of Object.values(param.fields)) {
        plain(field.label, id);
      }
    }
  };
  for (const schema of pluginSchemas) {
    balanced(schema.title, schema.name);
    balanced(schema.description, schema.name);
    for (const [name, param] of Object.entries(schema.params)) {
      checkParam(param, `${schema.name}.${name}`);
    }
  }
  for (const [name, param] of Object.entries(globalSchema)) {
    checkParam(param as ParamSchema, name);
  }
});
