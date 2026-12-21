import { minify, type Plugin } from 'vite';

/**
 * Finishes index.html for the first render:
 *
 * - Inlines the page's stylesheets (the shell's CSS), so the first render
 *   doesn't wait for a CSS request. The lazy chunks' CSS stays in separate
 *   files, loaded with their JS.
 * - Minifies inline classic scripts, which Vite leaves as written.
 *
 * It runs after the prerender has written index.html. The inlined files are
 * removed from the build, so the service worker plugin, which runs after
 * this, doesn't precache them.
 */
export default function htmlPlugin(): Plugin {
  return {
    name: 'svgomg-html',
    apply: 'build',
    enforce: 'post',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const html = bundle['index.html'];
        if (html?.type !== 'asset') return;
        const inlined = new Set<string>();

        let source = String(html.source).replace(
          /<link rel="stylesheet"[^>]*?href="\/([^"]+\.css)"[^>]*>/g,
          (tag, fileName: string) => {
            const css = bundle[fileName];
            if (css?.type !== 'asset') return tag;
            inlined.add(fileName);
            return `<style>${css.source}</style>`;
          },
        );

        const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
        for (const [tag, code] of scripts) {
          const result = await minify('inline.js', code, {});
          if (result.errors.length) {
            this.error(
              `Couldn't minify inline script: ${result.errors[0].message}`,
            );
          }
          // A function, since `$` patterns in a replacement string are special.
          source = source.replace(
            tag,
            () => `<script>${result.code.trim()}</script>`,
          );
        }

        html.source = source;
        for (const fileName of inlined) delete bundle[fileName];
      },
    },
  };
}
