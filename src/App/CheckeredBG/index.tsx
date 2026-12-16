import type { FunctionComponent } from 'preact';

import * as styles from './styles.module.css';

/** Behind the preview. Its colour follows the theme. */
const CheckeredBG: FunctionComponent = () => (
  <div class={styles.checkers}>
    <div class={styles.background} />
    <div class={styles.pattern} />
  </div>
);

export { CheckeredBG as default };
