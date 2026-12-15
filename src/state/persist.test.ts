import { expect, test } from 'vitest';
import { defaultSnapshot } from '../svgo/config';
import { diffFromDefaults, mergeWithDefaults } from './persist';

test('defaults store as nothing', () => {
  expect(diffFromDefaults(defaultSnapshot())).toEqual({});
});

test('changes round-trip', () => {
  const snapshot = defaultSnapshot();
  snapshot.global.multipass = true;
  snapshot.global.floatPrecision = 2;
  snapshot.plugins.removeDesc.enabled = false;
  snapshot.plugins.convertColors.params.currentColor = '*';

  const stored = diffFromDefaults(snapshot);
  expect(stored).toEqual({
    global: { multipass: true, floatPrecision: 2 },
    plugins: {
      removeDesc: { enabled: false },
      convertColors: { params: { currentColor: '*' } },
    },
  });
  expect(mergeWithDefaults(JSON.parse(JSON.stringify(stored)))).toEqual(
    snapshot,
  );
});

test('unknown and invalid stored values are dropped', () => {
  const merged = mergeWithDefaults({
    global: { multipass: 'yes', nonsense: 1, floatPrecision: 'x' },
    plugins: {
      notAPlugin: { enabled: true },
      convertColors: { params: { names2hex: 'no', bogus: true } },
    },
  });
  expect(merged).toEqual(defaultSnapshot());
});

test('garbage is ignored', () => {
  expect(mergeWithDefaults('nope')).toEqual(defaultSnapshot());
  expect(mergeWithDefaults(null)).toEqual(defaultSnapshot());
});
