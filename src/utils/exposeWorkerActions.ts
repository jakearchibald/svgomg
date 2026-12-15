type Actions = Record<string, (args: any) => unknown>;

/**
 * Exposes functions to `CallableWorker`. Each message carries the action
 * name, its args, and a port to reply on.
 */
export default function exposeWorkerActions(actions: Actions) {
  addEventListener('message', async (event: MessageEvent) => {
    const { action, returnPort, args } = event.data as {
      action: string;
      returnPort: MessagePort;
      args: unknown;
    };

    try {
      const fn = actions[action];
      if (!fn) throw Error(`Unknown worker action: ${action}`);
      const result = await fn(args);
      returnPort.postMessage({ action: 'done', result });
    } catch (error) {
      returnPort.postMessage({
        action: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
}
