import { optimize } from 'svgo/browser';
import type { Config } from 'svgo/browser';
import { expect, test } from 'vitest';
import {
  buildConfigFile,
  buildSVGOConfig,
  defaultSnapshot,
  type SettingsSnapshot,
} from './config';

const sample =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><!-- hi --><desc>d</desc><rect x="0" y="0" width="10" height="10" fill="#ff0000"/></svg>';

const decimals =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10.123456 10.123456"><path d="M1.123456 1.123456L5.987654 8.765432z"/><rect x="1.555555" y="2.444444" width="3.333333" height="4.777777" transform="translate(0.123456 0.654321)"/></svg>';

/** Evaluates a generated config file. */
async function loadConfigFile(source: string) {
  const url = `data:text/javascript,${encodeURIComponent(source)}`;
  return (await import(/* @vite-ignore */ url)).default;
}

// SVGO's defaults, except that convertShapeToPath rounds too.
test('default settings match SVGO with floatPrecision 3', () => {
  const ours = optimize(decimals, buildSVGOConfig(defaultSnapshot())).data;
  const svgos = optimize(decimals, { floatPrecision: 3 }).data;
  expect(ours).toBe(svgos);
});

test('default config file is preset-default with floatPrecision 3', () => {
  expect(buildConfigFile(defaultSnapshot())).toBe(
    "/** @type {import('svgo').Config} */\nexport default {\n  floatPrecision: 3,\n  plugins: [\n    'preset-default',\n  ],\n};\n",
  );
});

test('config file produces the same output as the app', async () => {
  const snapshot = defaultSnapshot();
  snapshot.global.multipass = true;
  snapshot.global.pretty = true;
  snapshot.global.floatPrecision = 1;
  snapshot.plugins.removeComments.enabled = false;
  snapshot.plugins.convertColors.params.currentColor = '/^#f00$/i';
  snapshot.plugins.convertColors.params.names2hex = false;
  snapshot.plugins.removeDimensions.enabled = true;
  snapshot.plugins.removeAttrs.enabled = true;
  snapshot.plugins.removeAttrs.params.attrs = ['fill'];

  const file = buildConfigFile(snapshot);
  expect(file).toContain('removeComments: false');
  expect(file).toContain('currentColor: /^#f00$/i');
  expect(file).not.toContain('rgb2hex');

  const fromFile = optimize(sample, await loadConfigFile(file)).data;
  const fromApp = optimize(sample, buildSVGOConfig(snapshot)).data;
  expect(fromFile).toBe(fromApp);
});

test('config file strings survive quotes, backslashes and newlines', async () => {
  const snapshot = defaultSnapshot();
  snapshot.plugins.removeAttrs.enabled = true;
  const awkward = 'a\'b"c\\d\\"e\nf\rg\u2028h\ti';
  snapshot.plugins.removeAttrs.params.attrs = [awkward];

  const config: Config = await loadConfigFile(buildConfigFile(snapshot));
  const plugin = config.plugins!.find(
    (p) => typeof p !== 'string' && p.name === 'removeAttrs',
  ) as { params: { attrs: string[] } };
  expect(plugin.params.attrs).toEqual([awkward]);
});

test('invalid plugins are left out', () => {
  const snapshot = defaultSnapshot();
  // Enabled, but it needs params to do anything.
  snapshot.plugins.removeAttrs.enabled = true;
  const names = buildSVGOConfig(snapshot).plugins!.map((p) =>
    typeof p === 'string' ? p : p.name,
  );
  expect(names).not.toContain('removeAttrs');
});

function paramOf(
  snapshot: SettingsSnapshot,
  plugin: string,
  param = 'floatPrecision',
) {
  const config = buildSVGOConfig(snapshot).plugins!.find(
    (p) => typeof p !== 'string' && p.name === plugin,
  );
  return (config as { params?: Record<string, unknown> }).params?.[param];
}

test('default precision applies to plugins that inherit', () => {
  const snapshot = defaultSnapshot();
  snapshot.global.floatPrecision = 1;
  snapshot.plugins.convertPathData.params.floatPrecision = 4;
  expect(buildSVGOConfig(snapshot)).not.toHaveProperty('floatPrecision');
  expect(paramOf(snapshot, 'cleanupNumericValues')).toBe(1);
  expect(paramOf(snapshot, 'convertTransform')).toBe(1);
  expect(paramOf(snapshot, 'convertPathData')).toBe(4);
});

test('a default precision of 0 gives cleanupNumericValues 1', () => {
  const snapshot = defaultSnapshot();
  snapshot.global.floatPrecision = 0;
  expect(paramOf(snapshot, 'cleanupNumericValues')).toBe(1);
  expect(paramOf(snapshot, 'convertPathData')).toBe(0);
  snapshot.plugins.cleanupNumericValues.params.floatPrecision = 0;
  expect(paramOf(snapshot, 'cleanupNumericValues')).toBe(0);
});

test('config file uses top-level floatPrecision only when it matches', async () => {
  const snapshot = defaultSnapshot();
  snapshot.global.floatPrecision = 1;
  let file = buildConfigFile(snapshot);
  expect(file).toContain('  floatPrecision: 1,\n  plugins');
  expect(optimize(decimals, await loadConfigFile(file)).data).toBe(
    optimize(decimals, buildSVGOConfig(snapshot)).data,
  );

  snapshot.plugins.convertPathData.params.floatPrecision = 4;
  file = buildConfigFile(snapshot);
  expect(file).not.toContain('  floatPrecision: 1,\n  plugins');
  expect(file).toContain('floatPrecision: 4');
  expect(optimize(decimals, await loadConfigFile(file)).data).toBe(
    optimize(decimals, buildSVGOConfig(snapshot)).data,
  );

  snapshot.plugins.convertPathData.params.floatPrecision = null;
  snapshot.global.floatPrecision = 0;
  file = buildConfigFile(snapshot);
  expect(file).not.toContain('  floatPrecision: 0,\n  plugins');
  expect(optimize(decimals, await loadConfigFile(file)).data).toBe(
    optimize(decimals, buildSVGOConfig(snapshot)).data,
  );
});

test('default transform precision applies to plugins that inherit', async () => {
  const snapshot = defaultSnapshot();
  snapshot.global.transformPrecision = 3;
  snapshot.plugins.convertTransform.params.transformPrecision = 7;
  expect(paramOf(snapshot, 'convertPathData', 'transformPrecision')).toBe(3);
  expect(paramOf(snapshot, 'convertTransform', 'transformPrecision')).toBe(7);

  const file = buildConfigFile(snapshot);
  expect(file).toContain('transformPrecision: 3');
  expect(file).toContain('transformPrecision: 7');
  expect(optimize(decimals, await loadConfigFile(file)).data).toBe(
    optimize(decimals, buildSVGOConfig(snapshot)).data,
  );
});

test('makeArcs can be switched off', async () => {
  // A quarter circle as a cubic curve. At precision 1 it's close enough to
  // become an arc.
  const curve =
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 100C55.228 100 100 55.228 100 0"/></svg>';
  const snapshot = defaultSnapshot();
  snapshot.global.floatPrecision = 1;
  expect(optimize(curve, buildSVGOConfig(snapshot)).data).toMatch(/d="[^"]*A/);

  snapshot.plugins.convertPathData.params.makeArcs = false;
  const file = buildConfigFile(snapshot);
  expect(file).toContain('makeArcs: false');

  const fromApp = optimize(curve, buildSVGOConfig(snapshot)).data;
  expect(fromApp).not.toMatch(/d="[^"]*[aA]/);
  expect(optimize(curve, await loadConfigFile(file)).data).toBe(fromApp);
});
