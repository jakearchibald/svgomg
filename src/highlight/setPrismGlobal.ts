// Stops Prism adding its own message listener when it loads in a worker.
// This has to be its own module, imported before prismjs, so it runs first.
(globalThis as any).Prism = { disableWorkerMessageHandler: true };
