import type { ComponentChildren, FunctionComponent } from 'preact';
import { useId, useRef } from 'preact/hooks';
import {
  useComputed,
  useSignal,
  useSignalEffect,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';

import * as styles from './styles.module.css';
import Rippler from '../../../../Rippler';
import Switch from '../Switch';
import Segmented from '../Segmented';
import ListEditor from '../ListEditor';
import Prose, { plainText } from '../Prose';
import type {
  EnumParam,
  JSONParam,
  JSONValue,
  NumberParam,
  ParamSchema,
  StringListParam,
  StringParam,
  ToggleGroupParam,
} from '../../../../../svgo/schemaTypes';
import { setDetailsOpen } from '../../../../../utils/detailsAnimation';

interface FieldProps<S extends ParamSchema> {
  schema: S;
  value: Signal<JSONValue>;
  id: string;
  label: string;
  disabled?: ReadonlySignal<boolean>;
}

interface AutoProps {
  /** What applies while unset, if it isn't fixed (`schema.autoValue`). */
  autoValue?: ReadonlySignal<number | null>;
  /** Explains the Inherit button. */
  autoTitle?: string;
}

const NumberInput: FunctionComponent<FieldProps<NumberParam> & AutoProps> = ({
  schema,
  value,
  id,
  label,
  disabled,
  autoValue,
  autoTitle = "Use SVGO's default",
}) => {
  const { min, max, step = 1, optional } = schema;
  // Small integer ranges get a slider, like SVGOMG 1.x's precision options.
  const useRange =
    min !== undefined && max !== undefined && (max - min) / step <= 20;
  // Precision-style params are unset by default; 3 is SVGO's usual precision.
  const fallback = Math.min(Math.max(3, min ?? -Infinity), max ?? Infinity);
  // Remembers the last value, so the slider doesn't jump when unset.
  const lastValue = useSignal<number>(
    (value.peek() as number | null) ?? schema.default ?? fallback,
  );
  const isAuto = useComputed(() => value.value === null);
  const appliedAutoValue = useComputed(
    () => autoValue?.value ?? schema.autoValue ?? null,
  );
  const displayValue = useComputed(() =>
    String(
      (value.value as number | null) ??
        appliedAutoValue.value ??
        lastValue.value,
    ),
  );
  const dimmedClass = useComputed(() => (isAuto.value ? styles.dimmed : ''));

  const onInput = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    if (input.value === '' || !input.validity.valid) return;
    lastValue.value = input.valueAsNumber;
    value.value = input.valueAsNumber;
  };

  if (!useRange) {
    return (
      <input
        id={id}
        type="number"
        class={styles.numberInput}
        min={min}
        max={max}
        step={step}
        placeholder={useComputed(() =>
          optional
            ? appliedAutoValue.value === null
              ? 'Inherit'
              : `Inherit (${appliedAutoValue.value})`
            : undefined,
        )}
        value={useComputed(() =>
          value.value === null ? '' : String(value.value),
        )}
        disabled={disabled}
        onInput={(event) => {
          if (optional && event.currentTarget.value === '') {
            value.value = null;
          } else onInput(event);
        }}
      />
    );
  }

  return (
    <div class={styles.range}>
      {optional && (
        <button
          type="button"
          class={styles.auto}
          aria-pressed={isAuto}
          title={autoTitle}
          disabled={disabled}
          onClick={() =>
            (value.value = isAuto.peek()
              ? (appliedAutoValue.peek() ?? lastValue.peek())
              : null)
          }
        >
          Inherit
          <Rippler />
        </button>
      )}
      {/* As in 1.x, the value only shows while the slider's in use, in a
          bubble that pops out of the thumb. */}
      <div
        class={styles.slider}
        style={useComputed(
          () =>
            `--progress: ${(Number(displayValue.value) - min!) / (max! - min!)}`,
        )}
      >
        <input
          id={id}
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={displayValue}
          disabled={disabled}
          class={dimmedClass}
          onInput={onInput}
        />
        <span class={styles.bubble} aria-hidden="true">
          <span class={styles.bubbleValue}>{displayValue}</span>
        </span>
      </div>
    </div>
  );
};

/** Short option lists are segmented controls; longer ones are a <select>. */
const EnumInput: FunctionComponent<FieldProps<EnumParam>> = ({
  schema,
  value,
  id,
  label,
  disabled,
}) => {
  const labelLength = schema.options.reduce((n, o) => n + o.label.length, 0);
  if (schema.options.length <= 3 && labelLength <= 22) {
    return (
      <Segmented
        label={label}
        options={schema.options}
        value={value as ReadonlySignal<string | number | boolean>}
        onChange={(v) => (value.value = v)}
        disabled={disabled}
      />
    );
  }

  const index = useComputed(() =>
    String(schema.options.findIndex((option) => option.value === value.value)),
  );
  return (
    <select
      id={id}
      value={index}
      disabled={disabled}
      onChange={(event) => {
        value.value = schema.options[Number(event.currentTarget.value)].value;
      }}
    >
      {schema.options.map((option, i) => (
        <option value={String(i)}>{option.label}</option>
      ))}
    </select>
  );
};

const StringInput: FunctionComponent<FieldProps<StringParam>> = ({
  schema,
  value,
  id,
  disabled,
}) => (
  <input
    id={id}
    type="text"
    spellcheck={false}
    placeholder={schema.placeholder}
    value={value as Signal<string>}
    disabled={disabled}
    onInput={(event) => (value.value = event.currentTarget.value)}
  />
);

const JSONInput: FunctionComponent<FieldProps<JSONParam>> = ({
  schema,
  value,
  id,
  disabled,
}) => {
  const draft = useSignal(JSON.stringify(value.peek(), null, 2));
  const error = useSignal<string | null>(null);

  // Follow outside changes, like a reset, unless the draft already matches.
  useSignalEffect(() => {
    const current = value.value;
    try {
      if (
        JSON.stringify(JSON.parse(draft.peek())) === JSON.stringify(current)
      ) {
        return;
      }
    } catch {
      // The draft is invalid, so replace it.
    }
    draft.value = JSON.stringify(current, null, 2);
    error.value = null;
  });

  return (
    <>
      <textarea
        id={id}
        spellcheck={false}
        placeholder={schema.placeholder}
        value={draft}
        disabled={disabled}
        aria-invalid={useComputed(() => error.value !== null)}
        onInput={(event) => {
          draft.value = event.currentTarget.value;
          try {
            value.value = JSON.parse(draft.value);
            error.value = null;
          } catch (e) {
            error.value = (e as Error).message;
          }
        }}
      />
      <span class={styles.error}>{error}</span>
    </>
  );
};

interface Props extends AutoProps {
  name: string;
  schema: ParamSchema;
  value: Signal<JSONValue>;
  disabled?: ReadonlySignal<boolean>;
}

/** Controls that need the full width go under the label. */
const isWide = (schema: ParamSchema) =>
  schema.type === 'string' ||
  schema.type === 'stringList' ||
  schema.type === 'objectList' ||
  schema.type === 'json' ||
  (schema.type === 'number' &&
    schema.min !== undefined &&
    schema.max !== undefined);

const ParamField: FunctionComponent<Props> = ({
  name,
  schema,
  value,
  disabled,
  autoValue,
  autoTitle,
}) => {
  const id = useId();
  // Labels and descriptions can mark code with backticks. Controls get the
  // plain text, for their accessible names.
  const rawLabel = schema.label ?? name;
  const label = plainText(rawLabel);
  const help = schema.description ?? null;

  if (schema.type === 'stringList' && schema.emptyEntry) {
    return (
      <SplitStringList
        name={name}
        schema={schema}
        emptyLabel={schema.emptyEntry.label}
        value={value}
        disabled={disabled}
      />
    );
  }

  if (schema.type === 'toggleGroup') {
    return (
      <ToggleGroup
        schema={schema}
        label={rawLabel}
        help={help}
        value={value}
        disabled={disabled}
      />
    );
  }

  if (schema.type === 'boolean') {
    // The whole row is the label, so it's an easy target.
    return (
      <label class={`${styles.row} ${styles.toggle}`}>
        <Text
          label={
            <span class={styles.label}>
              <Prose text={rawLabel} />
            </span>
          }
          help={help}
        />
        <Switch checked={value as Signal<boolean>} disabled={disabled} />
        <Rippler />
      </label>
    );
  }

  const props = { value, id, label, disabled };
  const control =
    schema.type === 'number' ? (
      <NumberInput
        schema={schema}
        autoValue={autoValue}
        autoTitle={autoTitle}
        {...props}
      />
    ) : schema.type === 'enum' ? (
      <EnumInput schema={schema} {...props} />
    ) : schema.type === 'string' ? (
      <StringInput schema={schema} {...props} />
    ) : schema.type === 'stringList' ? (
      <ListEditor
        value={value}
        label={label}
        placeholder={schema.placeholder}
        ordered={schema.ordered}
        disabled={disabled}
      />
    ) : schema.type === 'objectList' ? (
      <ListEditor
        value={value}
        label={label}
        fields={Object.entries(schema.fields).map(([fieldName, field]) => ({
          name: fieldName,
          ...field,
        }))}
        ordered={schema.ordered}
        disabled={disabled}
      />
    ) : (
      <JSONInput schema={schema} {...props} />
    );

  // List editors are groups of inputs, so they're labelled by the group
  // rather than a single input.
  const isList = schema.type === 'stringList' || schema.type === 'objectList';

  return (
    <div
      class={isWide(schema) ? `${styles.row} ${styles.wide}` : styles.row}
      role={isList ? 'group' : undefined}
      aria-labelledby={isList ? `${id}-label` : undefined}
    >
      <Text
        label={
          isList ? (
            <span id={`${id}-label`} class={styles.label}>
              <Prose text={rawLabel} />
            </span>
          ) : (
            <label for={id} class={styles.label}>
              <Prose text={rawLabel} />
            </label>
          )
        }
        help={help}
      />
      <div class={styles.control}>{control}</div>
    </div>
  );
};

const sameList = (a: JSONValue, b: JSONValue) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * A switch that turns a feature off (`false`), and while it's on, reveals a
 * field for each of its settings. The fields have their own signals, kept in
 * step with the setting, so they keep their values while it's off.
 */
const ToggleGroup: FunctionComponent<{
  schema: ToggleGroupParam;
  label: string;
  help: string | null;
  value: Signal<JSONValue>;
  disabled?: ReadonlySignal<boolean>;
}> = ({ schema, label, help, value, disabled }) => {
  const fieldEntries = Object.entries(schema.fields);
  const initial = value.peek() as Record<string, number> | false;
  const on = useComputed(() => value.value !== false);
  const fields = fieldEntries.map(([name, field]) => ({
    name,
    schema: field,
    // The field list is fixed, so this always calls the same hooks.
    value: useSignal<JSONValue>(initial ? initial[name] : field.default),
  }));
  const fieldValues = () =>
    Object.fromEntries(fields.map((f) => [f.name, f.value.value as number]));
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const firstRun = useRef(true);

  // Field edits update the setting, while it's on.
  useSignalEffect(() => {
    const next = fieldValues();
    if (on.peek() && !sameList(next, value.peek())) value.value = next;
  });

  // Other changes to the setting (a reset, an undo) update the fields.
  useSignalEffect(() => {
    const current = value.value;
    if (current === false) return;
    for (const f of fields) {
      const next = (current as Record<string, number>)[f.name];
      if (f.value.peek() !== next) f.value.value = next;
    }
  });

  useSignalEffect(() => {
    const open = on.value;
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setDetailsOpen(detailsRef.current!, open);
  });

  return (
    <>
      <label class={`${styles.row} ${styles.toggle}`}>
        <Text
          label={
            <span class={styles.label}>
              <Prose text={label} />
            </span>
          }
          help={help}
        />
        <Switch
          checked={on}
          disabled={disabled}
          onChange={(checked) => {
            value.value = checked
              ? Object.fromEntries(
                  fields.map((f) => [f.name, f.value.peek() as number]),
                )
              : false;
          }}
        />
        <Rippler />
      </label>
      <details ref={detailsRef} class={styles.group} open={initial !== false}>
        <summary class={styles.hiddenSummary} />
        {fields.map((f) => (
          <ParamField
            name={f.name}
            schema={f.schema}
            value={f.value}
            disabled={disabled}
          />
        ))}
      </details>
    </>
  );
};

/**
 * A string list where an empty entry has a meaning, shown as a switch for
 * the empty entry and a list for the rest. The setting is still one list, as
 * SVGO expects it, with the empty entry first when it's switched on.
 */
const SplitStringList: FunctionComponent<{
  name: string;
  schema: StringListParam;
  emptyLabel: string;
  value: Signal<JSONValue>;
  disabled?: ReadonlySignal<boolean>;
}> = ({ name, schema, emptyLabel, value, disabled }) => {
  const strings = () => value.peek() as string[];
  const hasEmpty = useComputed(() => (value.value as string[]).includes(''));
  // The list's own state. It can hold empty rows while they're being filled
  // in, which don't reach the setting, where they'd mean something else.
  const list = useSignal<JSONValue>(strings().filter(Boolean));
  const toSetting = (withEmpty: boolean, entries: string[]) => [
    ...(withEmpty ? [''] : []),
    ...entries.filter(Boolean),
  ];

  // List edits update the setting.
  useSignalEffect(() => {
    const next = toSetting(hasEmpty.peek(), list.value as string[]);
    if (!sameList(next, value.peek())) value.value = next;
  });

  // Other changes to the setting (a reset, an undo) update the list.
  useSignalEffect(() => {
    const entries = (value.value as string[]).filter(Boolean);
    if (!sameList(entries, (list.peek() as string[]).filter(Boolean))) {
      list.value = entries;
    }
  });

  const listSchema = { ...schema, emptyEntry: undefined };
  return (
    <>
      <label class={`${styles.row} ${styles.toggle}`}>
        <span class={styles.label}>
          <Prose text={emptyLabel} />
        </span>
        <Switch
          checked={hasEmpty}
          disabled={disabled}
          onChange={(checked) =>
            (value.value = toSetting(checked, strings().filter(Boolean)))
          }
        />
        <Rippler />
      </label>
      <ParamField
        name={name}
        schema={listSchema}
        value={list}
        disabled={disabled}
      />
    </>
  );
};

const Text: FunctionComponent<{
  label: ComponentChildren;
  help: string | null;
}> = ({ label, help }) => (
  <div class={styles.text}>
    {label}
    {help && (
      <span class={styles.help}>
        <Prose text={help} />
      </span>
    )}
  </div>
);

export { ParamField as default };
