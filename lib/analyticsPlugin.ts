import type { Plugin } from 'vite';

/**
 * Adds Cloudflare Web Analytics to production builds, if CF_BEACON_TOKEN is
 * set. It's cookieless, so it needs no consent banner. Find the token in the
 * Cloudflare dashboard under Web Analytics.
 */
export default function analyticsPlugin(): Plugin {
  const token = process.env.CF_BEACON_TOKEN;
  return {
    name: 'svgomg-analytics',
    apply: 'build',
    transformIndexHtml() {
      if (!token) return;
      return [
        {
          tag: 'script',
          injectTo: 'body',
          attrs: {
            defer: true,
            src: 'https://static.cloudflareinsights.com/beacon.min.js',
            'data-cf-beacon': JSON.stringify({ token }),
          },
        },
      ];
    },
  };
}
