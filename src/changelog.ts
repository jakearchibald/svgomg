/**
 * Shown in the menu as "Updated!" to returning users, listing entries newer
 * than the last one they saw. Newest first. `id` must be unique and is what
 * gets remembered, so never change an existing one.
 */
export const changelog: { id: string; date: string; changes: string[] }[] = [
  {
    id: '2.0.0',
    date: '2026-12',
    changes: [
      'New home: svgomg.jakearchibald.com',
      'Updated to SVGO 4',
      'Every plugin option is now editable',
      'Size can be measured with gzip, brotli, or no compression',
      'Copy your settings as an svgo.config.mjs',
      'Code view wraps long lines, keeping their indentation',
    ],
  },
];
