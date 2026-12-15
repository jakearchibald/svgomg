import { optimize, type CustomPlugin } from 'svgo/browser';
import exposeWorkerActions from '../utils/exposeWorkerActions';
import { buildSVGOConfig, type SettingsSnapshot } from './config';
import type { OptimizeResult, SVGDimensions } from './types';

/** A plugin that records the root <svg>'s size, for the preview. */
function createDimensionsExtractor() {
  const dimensions: SVGDimensions = { width: 0, height: 0 };
  const plugin: CustomPlugin = {
    name: 'svgomg-extract-dimensions',
    fn: () => ({
      element: {
        enter({ name, attributes }, parent) {
          if (name !== 'svg' || parent.type !== 'root') return;
          const { width, height, viewBox } = attributes;
          if (width !== undefined && height !== undefined) {
            dimensions.width = Number.parseFloat(width);
            dimensions.height = Number.parseFloat(height);
          }
          if (
            (!(dimensions.width > 0) || !(dimensions.height > 0)) &&
            viewBox !== undefined
          ) {
            const parts = viewBox.trim().split(/[\s,]+/);
            dimensions.width = Number.parseFloat(parts[2]);
            dimensions.height = Number.parseFloat(parts[3]);
          }
          // Percentages, or a missing size, fall back to a browser-like default.
          if (!(dimensions.width > 0)) dimensions.width = 300;
          if (!(dimensions.height > 0)) dimensions.height = 150;
        },
      },
    }),
  };
  return [dimensions, plugin] as const;
}

exposeWorkerActions({
  getDimensions(source: string): SVGDimensions {
    const [dimensions, plugin] = createDimensionsExtractor();
    optimize(source, { plugins: [plugin] });
    return dimensions;
  },

  optimize({
    source,
    settings,
  }: {
    source: string;
    settings: SettingsSnapshot;
  }): OptimizeResult {
    const markup = optimize(source, buildSVGOConfig(settings)).data;
    const [dimensions, plugin] = createDimensionsExtractor();
    optimize(markup, { plugins: [plugin] });

    return { markup, ...dimensions };
  },
});
