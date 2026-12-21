import type { FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import * as styles from './styles.module.css';
import { useComputed, useSignal } from '@preact/signals';

interface Props {
  onDrop: (file: File) => void;
}

const FileDrop: FunctionComponent<Props> = ({ onDrop }) => {
  const dragOver = useSignal(false);
  const inert = useComputed(() => !dragOver.value);
  // While it's showing, it's the drop target, so the pointer isn't crossing
  // elements underneath (and firing more dragenter/dragleave events).
  const style = useComputed(() =>
    dragOver.value ? 'opacity: 1; pointer-events: auto' : '',
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // dragenter and dragleave fire for every element the pointer crosses, so
    // count them; it's over the page while the count is above 0.
    let depth = 0;
    // Only file drags, not text or links dragged within the page.
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes('Files') ?? false;
    const reset = () => {
      depth = 0;
      dragOver.value = false;
    };

    document.addEventListener(
      'dragenter',
      (event) => {
        if (!hasFiles(event)) return;
        depth++;
        dragOver.value = true;
      },
      { signal },
    );

    document.addEventListener(
      'dragleave',
      (event) => {
        if (!hasFiles(event)) return;
        depth = Math.max(0, depth - 1);
        if (depth === 0) dragOver.value = false;
      },
      { signal },
    );

    document.addEventListener(
      'dragover',
      (event) => {
        if (!hasFiles(event)) return;
        // Allows dropping.
        event.preventDefault();
        event.dataTransfer!.dropEffect = 'copy';
      },
      { signal },
    );

    document.addEventListener(
      'drop',
      (event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        // There's no dragleave after a drop.
        reset();
        const file = event.dataTransfer!.files[0];
        if (file) onDrop(file);
      },
      { signal },
    );

    return () => controller.abort();
  }, []);

  return (
    <div inert={inert} style={style} class={styles.dropOverlay}>
      <span class={styles.text}>Drop it!</span>
    </div>
  );
};

export { FileDrop as default };
