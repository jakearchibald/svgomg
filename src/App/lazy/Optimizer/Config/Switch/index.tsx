import type { FunctionComponent } from 'preact';
import type { ReadonlySignal, Signal } from '@preact/signals';

import * as styles from './styles.module.css';

interface Props {
  checked: Signal<boolean> | ReadonlySignal<boolean>;
  disabled?: ReadonlySignal<boolean> | boolean;
  id?: string;
  /** Defaults to setting `checked`, which must then be writable. */
  onChange?: (checked: boolean) => void;
}

/** A styled native checkbox, with switch semantics. */
const Switch: FunctionComponent<Props> = ({
  checked,
  disabled,
  id,
  onChange,
}) => (
  <input
    id={id}
    type="checkbox"
    role="switch"
    class={styles.switch}
    checked={checked}
    disabled={disabled}
    onChange={(event) => {
      const value = event.currentTarget.checked;
      if (onChange) onChange(value);
      else (checked as Signal<boolean>).value = value;
    }}
  />
);

export { Switch as default };
