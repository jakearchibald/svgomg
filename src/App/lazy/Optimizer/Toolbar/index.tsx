import type { FunctionComponent } from 'preact';
import { useComputed } from '@preact/signals';

import * as styles from './styles.module.css';
import Rippler from '../../../Rippler';
import {
  activeTab,
  darkBackground,
  showMenu,
  type TabName,
} from '../../../../state/app';

const tabNames: TabName[] = ['Image', 'Markup'];

const menuSVG = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/></svg>`;
const bgSVG = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>`;

interface TabProps {
  name: TabName;
  onTabChange: (tab: TabName) => void;
}

const Tab: FunctionComponent<TabProps> = ({ name, onTabChange }) => {
  const selected = useComputed(() => activeTab.value === name);
  const className = useComputed(() =>
    selected.value ? `${styles.tab} ${styles.selected}` : styles.tab,
  );

  return (
    <label class={className}>
      <input
        type="radio"
        name="tab"
        value={name}
        checked={selected}
        onInput={() => onTabChange(name)}
      />
      <span class={styles.tabText}>{name}</span>
      <Rippler />
    </label>
  );
};

interface Props {
  onTabChange: (tab: TabName) => void;
}

const Toolbar: FunctionComponent<Props> = ({ onTabChange }) => {
  return (
    <div class={styles.toolbar}>
      <div class={styles.toolbarContent}>
        <button
          class={styles.iconBtn}
          type="button"
          title="Menu"
          onClick={() => (showMenu.value = true)}
        >
          <span
            class={styles.icon}
            dangerouslySetInnerHTML={{ __html: menuSVG }}
          />
          <Rippler />
        </button>
        <form class={styles.tabs}>
          {tabNames.map((name) => (
            <Tab name={name} onTabChange={onTabChange} />
          ))}
        </form>
        <button
          class={styles.iconBtn}
          type="button"
          title="Preview on a dark background"
          aria-pressed={darkBackground}
          onClick={() => (darkBackground.value = !darkBackground.value)}
        >
          <span
            class={styles.icon}
            dangerouslySetInnerHTML={{ __html: bgSVG }}
          />
          <Rippler />
        </button>
      </div>
    </div>
  );
};

export { Toolbar as default };
