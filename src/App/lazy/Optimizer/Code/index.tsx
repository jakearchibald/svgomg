import type { FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';
import { useSignal, useSignalEffect } from '@preact/signals';

import * as styles from './styles.module.css';
import './prism-theme.css';
import { highlight } from '../../../../highlight';
import { activeSource } from '../../../../state/optimize';

const Code: FunctionComponent = () => {
  const codeRef = useRef<HTMLElement>(null);
  const highlighted = useSignal('');

  useSignalEffect(() => {
    const source = activeSource.value;
    const controller = new AbortController();

    highlight(source, { signal: controller.signal })
      .then((html) => (highlighted.value = html))
      .catch((error) => {
        if (error.name !== 'AbortError') console.error(error);
      });

    return () => controller.abort();
  });

  // Set directly rather than through dangerouslySetInnerHTML, so a new
  // highlight doesn't re-render the component.
  useSignalEffect(() => {
    codeRef.current!.innerHTML = highlighted.value;
  });

  const onKeyDown = (event: KeyboardEvent) => {
    // Select-all selects just the code.
    if (event.key === 'a' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      getSelection()!.selectAllChildren(codeRef.current!);
    }
  };

  return (
    <div class={styles.code} tabIndex={0} onKeyDown={onKeyDown}>
      <pre>
        <code ref={codeRef} class="prism-code" />
      </pre>
    </div>
  );
};

export { Code as default };
