import type { FunctionComponent } from 'preact';
import {
  useComputed,
  useSignal,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals';
import { Show } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import Rippler from '../../../Rippler';
import ParamField from './ParamField';
import PluginRow from './PluginRow';
import Results from './Results';
import Segmented from './Segmented';
import Switch from './Switch';
import { plainText } from './Prose';
import { globalSchema } from '../../../../svgo/globalOptions';
import { pluginSchemas } from '../../../../svgo/plugins';
import { buildConfigFile } from '../../../../svgo/config';
import type { ParamSchema, PluginSchema } from '../../../../svgo/schemaTypes';
import type { Compression } from '../../../../compress';
import {
  compression,
  globalSettings,
  pluginSettings,
  previewAs,
  resetAll,
  settingsSnapshot,
  showOriginal,
  undoReset,
  type PreviewMode,
} from '../../../../state/settings';
import { showToast } from '../../../../state/toasts';

const compressionOptions: { value: Compression; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'gzip', label: 'gzip' },
  { value: 'brotli', label: 'brotli' },
];

const previewOptions: { value: PreviewMode; label: string; title: string }[] = [
  {
    value: 'html',
    label: 'HTML',
    title: 'As inline <svg> in an HTML page',
  },
  {
    value: 'xml',
    label: 'XML',
    title: 'As an SVG file, as in <img>, CSS, or opened directly',
  },
];

const presetPlugins = pluginSchemas.filter((s) => s.inPresetDefault);
const otherPlugins = pluginSchemas.filter((s) => !s.inPresetDefault);

/**
 * A js2svg option rather than a plugin, but listed with the preset plugins,
 * since that's where people look for it.
 */
const shortTagsSchema: PluginSchema = {
  name: 'useShortTags',
  title: globalSchema.useShortTags.label,
  description: globalSchema.useShortTags.description,
  inPresetDefault: true,
  params: {},
};
const presetRows = [...presetPlugins, shortTagsSchema];
const listedPlugins = [...pluginSchemas, shortTagsSchema];

const GlobalField: FunctionComponent<{ name: keyof typeof globalSchema }> = ({
  name,
}) => (
  <ParamField
    name={name}
    schema={globalSchema[name] as ParamSchema}
    value={globalSettings[name]}
  />
);

async function onResetAll() {
  const previous = resetAll();
  const action = await showToast('Settings reset', { actions: ['Undo'] });
  if (action === 'Undo') undoReset(previous);
}

async function onCopyConfig() {
  try {
    await navigator.clipboard.writeText(
      buildConfigFile(settingsSnapshot.peek()),
    );
    showToast('Copied svgo.config.mjs');
  } catch {
    showToast("Couldn't copy");
  }
}

const PluginGroup: FunctionComponent<{
  title: string;
  plugins: PluginSchema[];
  filter: ReadonlySignal<string>;
}> = ({ title, plugins, filter }) => {
  const hidden = useComputed(() =>
    plugins.every(
      (s) =>
        !plainText(`${s.title} ${s.name} ${s.description}`)
          .toLowerCase()
          .includes(filter.value),
    ),
  );
  return (
    <div class={styles.group} hidden={hidden}>
      <h3 class={styles.groupTitle}>{title}</h3>
      {plugins.map((schema) => (
        <PluginRow
          schema={schema}
          filter={filter}
          enabled={
            schema === shortTagsSchema
              ? (globalSettings.useShortTags as Signal<boolean>)
              : undefined
          }
        />
      ))}
    </div>
  );
};

const Config: FunctionComponent = () => {
  const filterText = useSignal('');
  const filter = useComputed(() => filterText.value.trim().toLowerCase());
  const enabledCount = useComputed(
    () =>
      Object.values(pluginSettings).filter((s) => s.enabled.value).length +
      (globalSettings.useShortTags.value ? 1 : 0),
  );
  const noMatches = useComputed(() =>
    listedPlugins.every(
      (s) =>
        !plainText(`${s.title} ${s.name} ${s.description}`)
          .toLowerCase()
          .includes(filter.value),
    ),
  );

  return (
    <div class={styles.config}>
      <div class={styles.inner}>
        {/* On small screens this scrolls, so "Show original" scrolls away
            with the settings, since there's too little room to pin it.
            Elsewhere only the settings scroll, so it's always to hand. */}
        <div class={styles.scrollArea}>
          <div class={styles.pinned}>
            <label class={styles.topRow}>
              <span>Show original</span>
              <Switch checked={showOriginal} />
              <Rippler />
            </label>
          </div>
          <div class={styles.configScroller}>
            <form onSubmit={(event) => event.preventDefault()}>
              <section class={styles.section}>
                <div class={styles.topRow}>
                  <span>Size with</span>
                  <Segmented
                    label="Compression used for sizes"
                    options={compressionOptions}
                    value={compression}
                    onChange={(v) => (compression.value = v as Compression)}
                  />
                </div>
                <div class={styles.topRow}>
                  <span>Preview as</span>
                  <Segmented
                    label="How the preview parses the SVG"
                    options={previewOptions}
                    value={previewAs}
                    onChange={(v) => (previewAs.value = v as PreviewMode)}
                  />
                </div>
              </section>

              <section class={styles.section}>
                <h2 class={styles.heading}>Output</h2>
                <GlobalField name="pretty" />
                <GlobalField name="multipass" />
                <GlobalField name="floatPrecision" />
                <GlobalField name="transformPrecision" />
              </section>

              <section class={styles.section}>
                <h2 class={styles.heading}>
                  Processors
                  <span class={styles.count}>
                    {enabledCount} of {listedPlugins.length} on
                  </span>
                </h2>
                <div class={styles.filter}>
                  <input
                    type="search"
                    placeholder="Filter processors"
                    aria-label="Filter processors"
                    value={filterText}
                    onInput={(event) =>
                      (filterText.value = event.currentTarget.value)
                    }
                  />
                </div>
                <PluginGroup
                  title="In SVGO's default preset"
                  plugins={presetRows}
                  filter={filter}
                />
                <PluginGroup
                  title="Others"
                  plugins={otherPlugins}
                  filter={filter}
                />
                <Show when={noMatches}>
                  <p class={styles.empty}>No processors match.</p>
                </Show>
              </section>

              <div class={styles.footer}>
                <button
                  type="button"
                  class={styles.button}
                  onClick={onCopyConfig}
                >
                  Copy svgo.config.mjs
                  <Rippler />
                </button>
                <button
                  type="button"
                  class={styles.button}
                  onClick={onResetAll}
                >
                  Reset all
                  <Rippler />
                </button>
              </div>
            </form>
          </div>
        </div>
        <Results />
      </div>
    </div>
  );
};

export { Config as default };
