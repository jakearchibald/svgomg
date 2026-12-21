type WorkerParams = ConstructorParameters<typeof Worker>;

/**
 * A worker that can be called like an async function, and aborted.
 *
 * Aborting terminates the worker (the only way to stop synchronous work like
 * SVGO), and a fresh one is started on the next call. Other calls in flight
 * on the terminated worker are sent again to the fresh one, since they weren't
 * aborted and would otherwise never settle.
 */
export default class CallableWorker {
  #workerArgs: WorkerParams;
  #worker: Worker | undefined;
  /** Calls in flight. Each (re)sends its call to the current worker. */
  #pending = new Set<() => void>();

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
    for (const send of this.#pending) send();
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

    return new Promise<R>((resolve, reject) => {
      let port: MessagePort | undefined;

      const send = () => {
        // A reply on the old port can't arrive once its worker is terminated.
        port?.close();
        const { port1, port2 } = new MessageChannel();
        port = port1;
        port1.onmessage = (event) => {
          done();
          if (event.data.action === 'done') resolve(event.data.result);
          else reject(Error(event.data.message));
        };
        this.#getWorker().postMessage({ action, returnPort: port2, args }, [
          port2,
        ]);
      };

      const done = () => {
        port?.close();
        this.#pending.delete(send);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        // Removed from pending first, so it isn't sent again.
        done();
        this.#terminate();
        reject(signal!.reason);
      };

      signal?.addEventListener('abort', onAbort);
      this.#pending.add(send);
      send();
    });
  }
}
