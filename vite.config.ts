import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import manifestPlugin from './lib/manifestPlugin.ts';
import swPlugin from './lib/swPlugin.ts';
import analyticsPlugin from './lib/analyticsPlugin.ts';
import htmlPlugin from './lib/htmlPlugin.ts';

const svgoVersion: string = JSON.parse(
  readFileSync(
    new URL('./node_modules/svgo/package.json', import.meta.url),
    'utf8',
  ),
).version;

const mainEntry = fileURLToPath(new URL('./src/main.tsx', import.meta.url));

interface ModuleGraph {
  getModuleInfo(id: string): { importedIds: readonly string[] } | null;
}

const reachableCache = new WeakMap<object, Set<string>>();

/** Whether `id` is `entry`, or reachable from it through static imports. */
function staticallyImportedBy(entry: string, id: string, ctx: ModuleGraph) {
  let reachable = reachableCache.get(ctx);
  if (!reachable) {
    reachable = new Set();
    const queue = [entry];
    while (queue.length) {
      const current = queue.pop()!;
      if (reachable.has(current)) continue;
      reachable.add(current);
      queue.push(...(ctx.getModuleInfo(current)?.importedIds ?? []));
    }
    reachableCache.set(ctx, reachable);
  }
  return reachable.has(id);
}

export default defineConfig({
  define: {
    // Importing it from svgo would pull all of SVGO into the main bundle.
    __SVGO_VERSION__: JSON.stringify(svgoVersion),
  },
  plugins: [
    preact({
      prerender: {
        enabled: true,
        renderTarget: '#app',
        prerenderScript: fileURLToPath(
          new URL('./src/prerender.tsx', import.meta.url),
        ),
      },
    }),
    manifestPlugin(),
    // Must come before swPlugin, which precaches whatever files are left.
    htmlPlugin(),
    swPlugin(),
    analyticsPlugin(),
  ],
  css: {
    modules: { localsConvention: 'camelCaseOnly' },
  },
  worker: { format: 'es' },
  build: {
    target: 'esnext',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rolldownOptions: {
      output: {
        // This replaces the manualChunks that @preact/preset-vite's prerender
        // plugin adds, which Rolldown warns about. That's fine: for us, it
        // only moves the modulepreload polyfill, which is turned off.
        codeSplitting: {
          groups: [
            {
              // Everything the page needs before the main interface (Preact,
              // signals, the menu, app state) goes in one file. Otherwise the
              // prerender entry, which shares these modules, splits them into
              // several chunks.
              name: (id, ctx) =>
                staticallyImportedBy(mainEntry, id, ctx) ? 'shell' : null,
              debugName: 'shell',
            },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
