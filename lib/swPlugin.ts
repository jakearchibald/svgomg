import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

/**
 * Emits /sw.js, precaching every file in the client build. The version is a
 * hash of the file names, which are content-hashed, and of index.html, which
 * isn't. The HTML changes without any file name changing when only its
 * inlined CSS, inline scripts, prerendered markup or analytics snippet do.
 * Either way, any change to the app produces a new service worker.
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

        const html = bundle['index.html'];
        const version = createHash('sha256')
          .update(assets.join('\n'))
          .update(html?.type === 'asset' ? html.source : '')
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
