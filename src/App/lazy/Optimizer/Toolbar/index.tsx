import type { FunctionComponent, TargetedMouseEvent } from 'preact';
import { useComputed } from '@preact/signals';

import * as styles from './styles.module.css';
import Rippler from '../../../Rippler';
import { activeTab, showMenu, type TabName } from '../../../../state/app';
import { theme, toggleTheme } from '../../../../state/theme';
import { startViewTransition } from '../../../../utils/viewTransition';

const tabNames: TabName[] = ['Image', 'Markup'];

const menuSVG = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/></svg>`;

/**
 * Switches theme in a view transition, revealing the new theme in a circle
 * that grows from the button (the CSS is in index.css).
 */
function onThemeClick(event: TargetedMouseEvent<HTMLButtonElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  // Far enough to reach the furthest corner of the viewport.
  const radius = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y),
  );
  const { style } = document.documentElement;
  style.setProperty('--reveal-x', `${x}px`);
  style.setProperty('--reveal-y', `${y}px`);
  style.setProperty('--reveal-r', `${radius}px`);
  startViewTransition({ types: ['theme-change'], update: toggleTheme });
}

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
      <span class={styles.tabText}>
        <span class={styles.tabLabel}>{name}</span>
      </span>
      <Rippler />
    </label>
  );
};

interface Props {
  onTabChange: (tab: TabName) => void;
}

const Toolbar: FunctionComponent<Props> = ({ onTabChange }) => {
  const themeLabel = useComputed(() =>
    theme.value === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );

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
          title={themeLabel}
          aria-label={themeLabel}
          onClick={onThemeClick}
        >
          {/* The moon in the light theme, the sun in the dark (see CSS). */}
          <span class={styles.themeIcon} />
          <Rippler />
        </button>
      </div>
    </div>
  );
};

export { Toolbar as default };
