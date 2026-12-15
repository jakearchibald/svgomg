import CallableWorker from '../utils/CallableWorker';
import workerURL from './highlight.worker?worker&url';

const worker = new CallableWorker(workerURL, {
  type: 'module',
  name: 'highlight',
});

/** Syntax-highlights SVG source into line HTML (see lines.ts). */
export function highlight(
  source: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<string> {
  return worker.call<string>('highlight', source, { signal });
}
