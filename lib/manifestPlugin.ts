import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

/**
 * Emits manifest.webmanifest at a fixed URL, with content-hashed icon URLs.
 *
 * The manifest lives outside /assets/ because its URL is part of the app's
 * identity, so it can't change between deploys.
 */
async function createManifest(iconURL: (name: string) => Promise<string>) {
  return {
    name: 'SVGOMG',
    short_name: 'SVGOMG',
    id: '/',
    scope: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#bababa',
    theme_color: '#303f9f',
    icons: [
      { src: await iconURL('icon.png'), sizes: '600x600', type: 'image/png' },
      {
        src: await iconURL('maskable.png'),
        sizes: '600x600',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    // Lets the installed app open .svg files from the OS. The page picks
    // them up through `launchQueue`.
    file_handlers: [{ action: '/', accept: { 'image/svg+xml': ['.svg'] } }],
    launch_handler: { client_mode: 'focus-existing' },
  };
}

export default function manifestPlugin(): Plugin {
  return {
    name: 'svgomg-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', async (_, res) => {
        const manifest = await createManifest(
          async (name) => `/src/imgs/${name}`,
        );
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(JSON.stringify(manifest, null, 2));
      });
    },
    async generateBundle() {
      if (this.environment.name !== 'client') return;
      const manifest = await createManifest(async (name) => {
        const ref = this.emitFile({
          type: 'asset',
          name,
          source: await readFile(
            new URL(`../src/imgs/${name}`, import.meta.url),
          ),
        });
        return `/${this.getFileName(ref)}`;
      });

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}
