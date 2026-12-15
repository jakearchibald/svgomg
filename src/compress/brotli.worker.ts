import exposeWorkerActions from '../utils/exposeWorkerActions';
import { brotliSize } from './brotliWasm';

const encoder = new TextEncoder();

exposeWorkerActions({
  brotliSize: (source: string) => brotliSize(encoder.encode(source)),
});
