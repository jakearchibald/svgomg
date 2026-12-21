import type { FunctionComponent } from 'preact';
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';

import * as styles from './styles.module.css';
import Rippler from '../../../../Rippler';
import Spinner from '../../../../Spinner';
import { output } from '../../../../../state/app';
import {
  inputSize,
  optimizeError,
  optimizing,
  outputSize,
} from '../../../../../state/optimize';
import { compression } from '../../../../../state/settings';
import { copyOutput } from '../../actions';
import { announce } from '../../../../../utils/announce';

const sizeFormat = new Intl.NumberFormat('en', {
  maximumFractionDigits: 2,
});

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${sizeFormat.format(bytes / 1024)} kB`;
  return `${sizeFormat.format(bytes / 1024 / 1024)} MB`;
}

const copySVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>`;
const downloadSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>`;

const Results: FunctionComponent = () => {
  const downloadURL = useSignal('');

  useSignalEffect(() => {
    const current = output.value;
    if (!current) {
      downloadURL.value = '';
      return;
    }
    const url = URL.createObjectURL(
      new Blob([current.text], { type: 'image/svg+xml' }),
    );
    downloadURL.value = url;
    return () => URL.revokeObjectURL(url);
  });

  const summary = useComputed(() => {
    if (optimizeError.value) return `Error: ${optimizeError.value}`;
    const before = inputSize.value;
    const after = outputSize.value;
    if (before === null || after === null) return '…';
    return `${formatSize(before)} → ${formatSize(after)}`;
  });

  // The main line leads with the output size. The original doesn't change
  // while settings do, so it's on the label line, leaving room for the change.
  const outputText = useComputed(() => {
    if (optimizeError.value) return `Error: ${optimizeError.value}`;
    const after = outputSize.value;
    return after === null ? '…' : formatSize(after);
  });

  /** How much smaller or bigger the output is, as a percentage of the input. */
  const change = useComputed(() => {
    const before = inputSize.value;
    const after = outputSize.value;
    if (optimizeError.value || !before || after === null) return null;
    const percent = Math.round((Math.abs(after - before) / before) * 100);
    return {
      bigger: after > before,
      // Rounding can make a small change look like none, so the arrow
      // follows the sizes rather than the rounded percentage.
      arrow: after < before ? '↓' : after > before ? '↑' : '',
      percent: `${percent}%`,
      words:
        after === before
          ? 'the same size'
          : `${percent}% ${after < before ? 'smaller' : 'bigger'}`,
    };
  });

  const percentClass = useComputed(() =>
    change.value?.bigger
      ? `${styles.percent} ${styles.bigger}`
      : styles.percent,
  );

  // Announce the result once it settles, rather than on every change (such as
  // each step while dragging a slider).
  useSignalEffect(() => {
    if (optimizing.value) return;
    const message = optimizeError.value
      ? summary.value
      : change.value &&
        `Optimised size ${summary.value}, ${change.value.words}.`;
    if (!message) return;
    const timeout = setTimeout(() => announce(message), 1000);
    return () => clearTimeout(timeout);
  });

  const label = useComputed(() => {
    const size =
      compression.value === 'none' ? 'Size' : `Size (${compression.value})`;
    const before = inputSize.value;
    return before === null ? size : `${size} · was ${formatSize(before)}`;
  });

  // Quick runs just update the numbers. Slow ones swap the new size and the
  // actions for a spinner, so they don't show (or copy) a stale result.
  const slow = useSignal(false);
  useSignalEffect(() => {
    if (!optimizing.value) {
      slow.value = false;
      return;
    }
    const timeout = setTimeout(() => (slow.value = true), 300);
    return () => clearTimeout(timeout);
  });
  const busyAttr = useComputed(() => (slow.value ? '' : undefined));

  const summaryClass = useComputed(
    () =>
      `${styles.summary} ${styles.fade}${optimizeError.value ? ` ${styles.error}` : ''}`,
  );

  const filename = useComputed(() => output.value?.filename ?? 'image.svg');
  const noOutput = useComputed(() => !output.value);

  return (
    <div class={styles.results} data-busy={busyAttr}>
      <div class={styles.sizes}>
        <span class={styles.label}>{label}</span>
        <span class={summaryClass}>
          {outputText}{' '}
          <span class={percentClass}>
            {/* The arrow is for sight; the hidden words say the same. */}
            <span aria-hidden="true">
              {useComputed(() => change.value?.arrow ?? '')}{' '}
              {useComputed(() => change.value?.percent ?? '')}
            </span>
            <span class={styles.visuallyHidden}>
              {useComputed(() => change.value?.words ?? '')}
            </span>
          </span>
        </span>
      </div>
      <button
        type="button"
        class={`${styles.iconButton} ${styles.fade}`}
        inert={slow}
        title="Copy as text"
        disabled={noOutput}
        onClick={copyOutput}
      >
        <span
          class={styles.icon}
          dangerouslySetInnerHTML={{ __html: copySVG }}
        />
        <Rippler />
      </button>
      <a
        class={`${styles.iconButton} ${styles.download} ${styles.fade}`}
        inert={slow}
        title="Download"
        href={downloadURL}
        download={filename}
        aria-disabled={noOutput}
      >
        <span
          class={styles.icon}
          dangerouslySetInnerHTML={{ __html: downloadSVG }}
        />
        <Rippler />
      </a>
      <div class={styles.spinner}>
        <Spinner show={slow} delay={0} />
      </div>
    </div>
  );
};

export { Results as default };
