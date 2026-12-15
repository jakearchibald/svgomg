import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

/**
 * Emits /sw.js, precaching every file in the client build. The version is a
 * hash of the file names, which are content-hashed, so any change to the app
 * produces a new service worker.
 */
export default function swPlugin(): Plugin {
  return {
    name: 'svgomg-sw',
    apply: 'build',
    enforce: 'post',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle: {
      // After the prerender and htmlPlugin have finished changing the
      // file list.
      order: 'post',
      async handler(_, bundle) {
        const assets = Object.keys(bundle)
          .filter(
            (fileName) =>
              fileName !== 'index.html' &&
              !fileName.endsWith('.map') &&
              !fileName.startsWith('.vite/') &&
              // Only used at build time.
              !fileName.includes('/prerender-'),
          )
          .map((fileName) => `/${fileName}`)
          .sort();

        const version = createHash('sha256')
          .update(assets.join('\n'))
          .digest('hex')
          .slice(0, 12);

        const template = await readFile(
          new URL('../src/sw/sw.js', import.meta.url),
          'utf8',
        );

        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template
            .replace('__VERSION__', version)
            .replace('__ASSETS__', JSON.stringify(assets, null, 2)),
        });
      },
    },
  };
}
