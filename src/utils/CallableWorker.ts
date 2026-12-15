type WorkerParams = ConstructorParameters<typeof Worker>;

/**
 * A worker that can be called like an async function, and aborted.
 *
 * Aborting terminates the worker (the only way to stop synchronous work like
 * SVGO), and a fresh one is started on the next call.
 */
export default class CallableWorker {
  #workerArgs: WorkerParams;
  #worker: Worker | undefined;

  constructor(...args: WorkerParams) {
    this.#workerArgs = args;
  }

  #getWorker(): Worker {
    this.#worker ??= new Worker(...this.#workerArgs);
    return this.#worker;
  }

  #terminate() {
    this.#worker?.terminate();
    this.#worker = undefined;
  }

  /** Starts the worker ahead of time, so the first call is faster. */
  warm(): void {
    this.#getWorker();
  }

  call<R>(
    action: string,
    args?: unknown,
    { signal }: { signal?: AbortSignal } = {},
  ): Promise<R> {
    signal?.throwIfAborted();

    const worker = this.#getWorker();
    const { port1, port2 } = new MessageChannel();

    return new Promise<R>((resolve, reject) => {
      const onAbort = () => {
        this.#terminate();
        done();
        reject(signal!.reason);
      };

      const done = () => {
        port1.close();
        signal?.removeEventListener('abort', onAbort);
      };

      signal?.addEventListener('abort', onAbort);

      port1.onmessage = (event) => {
        done();
        if (event.data.action === 'done') resolve(event.data.result);
        else reject(Error(event.data.message));
      };

      worker.postMessage({ action, returnPort: port2, args }, [port2]);
    });
  }
}
