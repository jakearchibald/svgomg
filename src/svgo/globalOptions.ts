import type { ParamSchema } from './schemaTypes';

/**
 * Top-level options, described like plugin params so the UI can render them
 * the same way. `config.ts` maps them onto SVGO's config. The precisions are
 * defaults that plugins' own precision params inherit.
 */
export const globalSchema = {
  multipass: {
    type: 'boolean',
    label: 'Multipass',
    default: false,
  },
  floatPrecision: {
    type: 'number',
    label: 'Default number precision',
    default: 3,
    min: 0,
    max: 10,
    step: 1,
  },
  transformPrecision: {
    type: 'number',
    label: 'Default transform precision',
    default: 5,
    min: 0,
    max: 10,
    step: 1,
  },
  pretty: {
    type: 'boolean',
    label: 'Prettify markup',
    default: false,
  },
  useShortTags: {
    type: 'boolean',
    label: 'Self-close empty elements',
    description: 'Write `<path/>` rather than `<path></path>`.',
    default: true,
  },
} satisfies Record<string, ParamSchema>;

export type GlobalOptionName = keyof typeof globalSchema;
