import { renderToString } from 'preact-render-to-string';

/**
 * Called at build time by @preact/preset-vite to produce the static,
 * pre-JS render of the page.
 */
export async function prerender() {
  // Imported here rather than statically, so the client entry doesn't pull in
  // preact-render-to-string.
  const { default: App } = await import('./App');

  return { html: renderToString(<App />) };
}
