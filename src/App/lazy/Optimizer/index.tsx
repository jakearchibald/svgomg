import type { FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import {
  useComputed,
  useSignal,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';
import { Show } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import Toolbar from './Toolbar';
import SVGRenderer from './SVGRenderer';
import PinchZoom from './PinchZoom';
import Config from './Config';
import Code from './Code';
import { activeTab, openSVG, output, type TabName } from '../../../state/app';
import { activeSVG, inputSVG } from '../../../state/optimize';
import type { RenderableSVG } from '../../../state/optimize';
import { startViewTransition } from '../../../utils/viewTransition';
import { copyOutput } from './actions';
import { endIntroWhenDone, startIntro } from './intro';

interface Props {
  inert: Signal<boolean>;
}

/** True if the event target is somewhere the user is typing. */
const inTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches('input, textarea, select'));

function onTabChange(tab: TabName) {
  startViewTransition({
    types: ['tab-change'],
    update: () => (activeTab.value = tab),
  });
}

const Optimizer: FunctionComponent<Props> = ({ inert }) => {
  const showCode = useComputed(() => activeTab.value === 'Markup');

  const rootRef = useRef<HTMLDivElement>(null);
  const intro = useSignal(true);

  useEffect(() => {
    startIntro();
    endIntroWhenDone(rootRef.current!, () => (intro.value = false));
    const controller = new AbortController();
    const { signal } = controller;

    // Pasting SVG anywhere opens it.
    document.addEventListener(
      'paste',
      (event) => {
        if (inTextField(event.target)) return;
        const text = event.clipboardData?.getData('text') ?? '';
        if (!text.includes('</svg>')) return;
        event.preventDefault();
        openSVG(text, 'image.svg');
      },
      { signal },
    );

    // Copying with nothing selected copies the output.
    document.addEventListener(
      'copy',
      (event) => {
        if (inTextField(event.target)) return;
        if (!getSelection()?.isCollapsed) return;
        if (!output.value) return;
        event.preventDefault();
        copyOutput();
      },
      { signal },
    );

    return () => controller.abort();
  }, []);

  return (
    <div
      ref={rootRef}
      inert={inert}
      class={styles.optimizer}
      // Removed, rather than set to "false", once the intro's done.
      data-intro={useComputed(() => (intro.value ? '' : undefined))}
    >
      <Toolbar onTabChange={onTabChange} />
      <div class={styles.editArea}>
        {/* Hidden rather than removed while the markup's showing, so it keeps
            its zoom and pan, and the preview doesn't reload. */}
        <Show when={activeSVG}>
          {() => (
            <PinchZoom hidden={showCode} fit={inputSVG}>
              <SVGRenderer svg={activeSVG as ReadonlySignal<RenderableSVG>} />
            </PinchZoom>
          )}
        </Show>
        <Show when={showCode}>
          <Code />
        </Show>
        <Config />
      </div>
    </div>
  );
};

export { Optimizer as default };
