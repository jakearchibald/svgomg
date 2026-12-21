import type { FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';
import { useComputed, type ReadonlySignal } from '@preact/signals';

import * as styles from './styles.module.css';

type Value = string | number | boolean;

interface Props {
  options: { value: Value; label: string; title?: string }[];
  value: ReadonlySignal<Value | null>;
  onChange: (value: Value) => void;
  label: string;
  disabled?: ReadonlySignal<boolean>;
}

const Option: FunctionComponent<{
  name: string;
  option: Props['options'][number];
  value: Props['value'];
  onChange: Props['onChange'];
  disabled?: Props['disabled'];
}> = ({ name, option, value, onChange, disabled }) => (
  <label class={styles.option} title={option.title}>
    <input
      type="radio"
      name={name}
      checked={useComputed(() => value.value === option.value)}
      disabled={disabled}
      onChange={() => onChange(option.value)}
    />
    <span class={styles.label} data-label={option.label}>
      <span class={styles.text}>{option.label}</span>
    </span>
  </label>
);

/**
 * Radio buttons styled as a segmented control, for short option lists.
 *
 * The selected look is a second, bold copy of the labels on a white pill,
 * clipped to the selected segment. Moving the clip animates the selection
 * from one segment to another while the text stays still.
 */
const Segmented: FunctionComponent<Props> = ({
  options,
  value,
  onChange,
  label,
  disabled,
}) => {
  const name = useId();
  const style = useComputed(
    () =>
      `--count: ${options.length}; --index: ${Math.max(
        0,
        options.findIndex((option) => option.value === value.value),
      )}`,
  );
  const hasValue = useComputed(() =>
    options.some((option) => option.value === value.value),
  );

  return (
    <div
      class={styles.segmented}
      role="radiogroup"
      aria-label={label}
      style={style}
    >
      {options.map((option) => (
        <Option
          name={name}
          option={option}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      ))}
      <div
        class={styles.indicator}
        aria-hidden="true"
        hidden={useComputed(() => !hasValue.value)}
      >
        <div class={styles.selected}>
          {options.map((option) => (
            <span class={styles.label}>
              <span class={styles.text}>{option.label}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

export { Segmented as default };
