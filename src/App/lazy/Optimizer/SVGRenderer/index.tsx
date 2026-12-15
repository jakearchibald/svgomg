import type { FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { useComputed, type ReadonlySignal } from '@preact/signals';

import * as styles from './styles.module.css';
import type { RenderableSVG } from '../../../../state/optimize';
import { fadeInFirstSVG, svgIntroPending } from '../intro';

interface Props {
  svg: ReadonlySignal<RenderableSVG>;
}

/**
 * Renders in a sandboxed iframe with an opaque origin. Scripts are allowed,
 * since some SVGs use them for animation or interaction, but they can't reach
 * this page.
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

  const srcDoc = useComputed(
    () =>
      '<!DOCTYPE html><style>html,body{margin:0;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>' +
      svg.value.markup,
  );

  return (
    <iframe
      ref={iframeRef}
      class={styles.iframe}
      width={width}
      height={height}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      title="Preview"
    />
  );
};

export { SVGRenderer as default };
