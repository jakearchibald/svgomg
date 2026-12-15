import CallableWorker from '../utils/CallableWorker';
import type { SettingsSnapshot } from './config';
import type { OptimizeResult, SVGDimensions } from './types';
import workerURL from './svgo.worker?worker&url';

const worker = new CallableWorker(workerURL, { type: 'module', name: 'SVGO' });

/** Starts the worker early, so it's ready by the time an SVG is opened. */
export const warmSVGOWorker = () => worker.warm();

export function getDimensions(
  source: string,
  { signal }: { signal?: AbortSignal } = {},
) {
  return worker.call<SVGDimensions>('getDimensions', source, { signal });
}

export function optimize(
  source: string,
  settings: SettingsSnapshot,
  { signal }: { signal?: AbortSignal } = {},
) {
  return worker.call<OptimizeResult>(
    'optimize',
    { source, settings },
    { signal },
  );
}
