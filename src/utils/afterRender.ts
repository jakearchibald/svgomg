/**
 * Resolves after Preact has rendered pending signal updates. Preact flushes
 * renders in a microtask, so a macrotask is guaranteed to come after.
 */
export const afterRender = () =>
  new Promise<void>((resolve) => setTimeout(resolve));
