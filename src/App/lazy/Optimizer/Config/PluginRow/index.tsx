import type { FunctionComponent } from 'preact';
import { useId, useRef } from 'preact/hooks';
import {
  useComputed,
  useSignal,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';
import { Show } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import Rippler from '../../../../Rippler';
import Switch from '../Switch';
import ParamField from '../ParamField';
import Prose, { plainText } from '../Prose';
import type {
  JSONValue,
  ParamSchema,
  PluginSchema,
} from '../../../../../svgo/schemaTypes';
import { inheritedValue } from '../../../../../svgo/config';
import { setDetailsOpen } from '../../../../../utils/detailsAnimation';
import {
  globalSettings,
  pluginParamsModified,
  pluginSettings,
  resetPluginParams,
} from '../../../../../state/settings';

const inheritTitles: Record<string, string> = {
  floatPrecision: 'Use the default number precision',
  transformPrecision: 'Use the default transform precision',
  degPrecision: 'Work it out from the other precisions',
};

const PluginParamField: FunctionComponent<{
  pluginName: string;
  name: string;
  schema: ParamSchema;
  value: Signal<JSONValue>;
}> = ({ pluginName, name, schema, value }) => {
  // What applies while the param is unset, if it inherits a global setting.
  const autoValue = useComputed(() =>
    inheritedValue(pluginName, name, {
      floatPrecision: globalSettings.floatPrecision.value,
      transformPrecision: globalSettings.transformPrecision.value,
    }),
  );
  return (
    <ParamField
      name={name}
      schema={schema}
      value={value}
      autoValue={autoValue}
      autoTitle={inheritTitles[name]}
    />
  );
};

const chevronSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>`;

interface Props {
  schema: PluginSchema;
  /** Lower-cased filter text. Rows that don't match are hidden. */
  filter: ReadonlySignal<string>;
  /**
   * For rows that aren't SVGO plugins, but are listed as one. They have no
   * params or docs page.
   */
  enabled?: Signal<boolean>;
}

const PluginRow: FunctionComponent<Props> = ({
  schema,
  filter,
  enabled: enabledOverride,
}) => {
  const settings = pluginSettings[schema.name];
  const enabled = enabledOverride ?? settings.enabled;
  const paramEntries = Object.entries(schema.params);
  const hasParams = paramEntries.length > 0;
  const id = useId();
  // Whether it's open, or opening. It changes as soon as it's toggled, while
  // the details element stays open until its closing animation ends.
  const open = useSignal(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const modified = useComputed(
    () => hasParams && pluginParamsModified(schema.name),
  );
  const problem = useComputed(() => {
    if (!enabled.value || !schema.validate) return null;
    const params = Object.fromEntries(
      Object.entries(settings.params).map(([name, s]) => [name, s.value]),
    );
    return schema.validate(params);
  });
  const searchText = plainText(
    `${schema.title} ${schema.name} ${schema.description}`,
  ).toLowerCase();
  const hidden = useComputed(() => !searchText.includes(filter.value));
  const rowClass = useComputed(() => {
    const classes = [styles.plugin];
    if (open.value) classes.push(styles.open);
    if (!enabled.value) classes.push(styles.off);
    return classes.join(' ');
  });

  const title = (
    <span class={styles.title}>
      {/* One flex item, so the text and its code wrap together. */}
      <span>
        <Prose text={schema.title} />
      </span>
      <Show when={modified}>
        <span class={styles.modified} title="Options changed">
          <span class={styles.visuallyHidden}>(options changed)</span>
        </span>
      </Show>
    </span>
  );

  return (
    <div class={rowClass} hidden={hidden}>
      {/* The ripple covers the whole row, including the switch. */}
      <div class={styles.header}>
        <button
          type="button"
          class={styles.name}
          aria-expanded={open}
          aria-controls={`${id}-options`}
          onClick={() => {
            open.value = !open.value;
            setDetailsOpen(detailsRef.current!, open.value);
          }}
        >
          <span
            class={styles.chevron}
            dangerouslySetInnerHTML={{ __html: chevronSVG }}
          />
          {title}
        </button>
        {/* The whole end of the row toggles the switch, not just the switch
            itself, since it all ripples. */}
        <label class={styles.switchArea}>
          <Switch id={`${id}-switch`} checked={enabled} />
        </label>
        <Rippler />
      </div>
      <Show when={problem}>
        {(message) => <p class={styles.problem}>{message}</p>}
      </Show>
      {/* Every row expands, even without options, to show the description
          and docs link. A details element, so find-in-page can search
          options and open them. The button above is the control, since the
          header also holds the switch, which can't go in a <summary>; the
          summary is hidden. */}
      <details
        ref={detailsRef}
        id={`${id}-options`}
        onToggle={(event) => {
          // Opened by find-in-page. Closing is only ever done by the button.
          if (event.currentTarget.open) open.value = true;
        }}
      >
        <summary class={styles.hiddenSummary}>Options</summary>
        {/* Spacing is on this wrapper, since the content box should have
              none while collapsed. */}
        <div class={styles.optionsInner}>
          <p class={styles.description}>
            <Prose text={schema.description} />
            {/* Rows that aren't SVGO plugins have no plugin docs page. */}
            {!enabledOverride && (
              <>
                {' '}
                <a
                  href={`https://svgo.dev/docs/plugins/${schema.name}/`}
                  target="_blank"
                >
                  Docs
                </a>
              </>
            )}
          </p>
          {paramEntries.map(([name, paramSchema]) => (
            <PluginParamField
              pluginName={schema.name}
              name={name}
              schema={paramSchema}
              value={settings.params[name]}
            />
          ))}
          <Show when={modified}>
            <div class={styles.actions}>
              <button
                type="button"
                class={styles.textButton}
                onClick={() => resetPluginParams(schema.name)}
              >
                Reset options
                <Rippler />
              </button>
            </div>
          </Show>
        </div>
      </details>
    </div>
  );
};

export { PluginRow as default };
