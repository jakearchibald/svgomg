import type { FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import {
  useComputed,
  useSignalEffect,
  type ReadonlySignal,
} from '@preact/signals';

import * as styles from './styles.module.css';
import type { RenderableSVG } from '../../../../state/optimize';
import { previewAs } from '../../../../state/settings';
import { fadeInFirstSVG, svgIntroPending } from '../intro';

// The SVG keeps its own sizing, as it would inline. display: block stops the
// inline baseline gap adding to its height.
const htmlPrefix =
  '<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}body>svg{display:block}</style>';

interface Props {
  svg: ReadonlySignal<RenderableSVG>;
}

/**
 * Renders in a sandboxed iframe with an opaque origin. Scripts are allowed,
 * since some SVGs use them for animation or interaction, but they can't reach
 * this page.
 *
 * The previewAs setting picks the parser. 'html' wraps the SVG in an HTML
 * page, as if inlined. 'xml' loads it as its own document (image/svg+xml), as
 * in <img> or opened directly. They can differ: the HTML parser only knows
 * the xlink: prefix, so something like x:href only works as XML.
 */
const SVGRenderer: FunctionComponent<Props> = ({ svg }) => {
  const width = useComputed(() => Math.ceil(svg.value.width));
  const height = useComputed(() => Math.ceil(svg.value.height));
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // The first SVG fades in once it's rendered, rather than when the iframe
  // appears. Later loads (other SVGs, the optimised version, remounts after
  // switching tabs) don't.
  useEffect(() => {
    if (!svgIntroPending()) return;
    const iframe = iframeRef.current!;
    iframe.style.opacity = '0';
    const onLoad = () => {
      iframe.style.opacity = '';
      fadeInFirstSVG(iframe);
    };
    iframe.addEventListener('load', onLoad, { once: true });
    return () => iframe.removeEventListener('load', onLoad);
  }, []);

  useSignalEffect(() => {
    const { markup } = svg.value;
    const blob =
      previewAs.value === 'html'
        ? new Blob([htmlPrefix, markup], { type: 'text/html' })
        : new Blob([markup], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    iframeRef.current!.src = url;
    return () => URL.revokeObjectURL(url);
  });

  return (
    <iframe
      ref={iframeRef}
      class={styles.iframe}
      width={width}
      height={height}
      sandbox="allow-scripts"
      title="Preview"
    />
  );
};

export { SVGRenderer as default };
