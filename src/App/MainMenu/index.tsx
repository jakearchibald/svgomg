import type { FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { effect, useComputed, useSignal } from '@preact/signals';
import { Show } from '@preact/signals/utils';

import * as styles from './styles.module.css';
import Spinner from '../Spinner';
import demoImageURL from '../../imgs/car-demo.svg';
import Rippler from '../Rippler';
import MenuIcon, {
  contributeIcon,
  demoIcon,
  openIcon,
  pasteIcon,
} from './MenuIcon';
import { input, menuSpinner, openSVG, showMenu } from '../../state/app';
import { changelog } from '../../changelog';

const logoSVG = `<svg viewBox="0 0 600 600" aria-hidden="true"><path fill="#0097a7" d="M0 1.995h600V600H0z"/><path fill="#00bcd4" d="M0 0h600v395.68H0z"/><path d="M269.224 530.33 519 395.485H269.224V530.33zM214.35 91.847H519v303.638H214.35V91.847z" opacity=".22"/><path fill="#fff" d="M80 341.735h189.224V530.33H80z"/></svg>`;

const LAST_SEEN_KEY = 'svgomg-last-seen-change';

const SpinnerPosition = { Open: 0, Paste: 1, Demo: 2 } as const;
type SpinnerPosition = (typeof SpinnerPosition)[keyof typeof SpinnerPosition];

/** Changes the user hasn't seen. Empty on a first visit. */
function unseenChanges() {
  let lastSeen: string | null;
  try {
    lastSeen = localStorage.getItem(LAST_SEEN_KEY);
    localStorage.setItem(LAST_SEEN_KEY, changelog[0].id);
  } catch {
    // Storage is blocked, so there's no way to know what's been seen.
    return [];
  }
  if (lastSeen === null) return [];
  const index = changelog.findIndex((entry) => entry.id === lastSeen);
  return changelog.slice(0, index === -1 ? changelog.length : index);
}

const MainMenu: FunctionComponent = () => {
  const menuRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pasteInputRef = useRef<HTMLTextAreaElement>(null);
  const spinnerPosition = useSignal<SpinnerPosition>(SpinnerPosition.Open);
  const updates = useSignal<typeof changelog>([]);
  const unseen = useComputed(() =>
    updates.value.length > 0 ? updates.value : null,
  );
  const menuInert = useComputed(() => !showMenu.value);
  const className = useComputed(() =>
    showMenu.value ? styles.mainMenu : `${styles.mainMenu} ${styles.hidden}`,
  );
  const spinnerAt = (position: SpinnerPosition) =>
    useComputed(() => menuSpinner.value && spinnerPosition.value === position);
  const openSpinner = spinnerAt(SpinnerPosition.Open);
  const pasteSpinner = spinnerAt(SpinnerPosition.Paste);
  const demoSpinner = spinnerAt(SpinnerPosition.Demo);

  const onFileInputChange = () => {
    const file = fileInputRef.current!.files?.[0];
    if (!file) return;
    spinnerPosition.value = SpinnerPosition.Open;
    openSVG(file, file.name);
    // Allows the same file to be chosen again.
    fileInputRef.current!.value = '';
  };

  const onPasteInput = () => {
    const textarea = pasteInputRef.current!;
    if (!textarea.value.includes('</svg>')) return;
    spinnerPosition.value = SpinnerPosition.Paste;
    openSVG(textarea.value, 'image.svg');
    textarea.value = '';
  };

  const onDemoClick = () => {
    spinnerPosition.value = SpinnerPosition.Demo;
    openSVG(new URL(demoImageURL, location.href), 'demo.svg');
  };

  useEffect(() => {
    // The menu is in the static render, so the user may have picked a file,
    // pasted, or clicked Demo before the JS arrived (see index.html).
    const early = self.svgomgEarly;
    if (early) early.ready = true;
    if (fileInputRef.current!.files?.length) onFileInputChange();
    else if (pasteInputRef.current!.value) onPasteInput();
    else if (early?.demo) onDemoClick();

    // The static render's spinners stay until the open finishes, then the
    // normal spinners take over.
    const stopEarlySpinners = effect(() => {
      if (menuSpinner.value) return;
      for (const row of menuRef.current!.querySelectorAll('[data-pending]')) {
        row.removeAttribute('data-pending');
      }
    });

    updates.value = unseenChanges();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'o' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        fileInputRef.current!.click();
      } else if (event.key === 'Escape' && input.value) {
        showMenu.value = false;
      }
    };
    addEventListener('keydown', onKeyDown);
    return () => {
      stopEarlySpinners();
      removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div class={className} inert={menuInert}>
      <div
        onClick={() => {
          if (input.value) showMenu.value = false;
        }}
        class={styles.overlay}
      />
      <div class={styles.menuContainer}>
        <nav ref={menuRef} class={styles.menu}>
          <div class={styles.appTitle}>
            <div
              class={styles.logo}
              dangerouslySetInnerHTML={{ __html: logoSVG }}
            />
            <div class={styles.titleText}>
              <h1>SVGOMG</h1>
              <p>
                Powered by{' '}
                <a href="https://github.com/svg/svgo">
                  SVGO v{__SVGO_VERSION__}
                </a>
              </p>
            </div>
          </div>
          <ul class={styles.menuList}>
            <li>
              {/* A label, so it works in the static render before JS. */}
              <label class={styles.menuItem}>
                <MenuIcon icon={openIcon} />
                <span class={styles.menuItemText}>Open SVG</span>
                <Spinner show={openSpinner} />
                <input
                  ref={fileInputRef}
                  onChange={onFileInputChange}
                  type="file"
                  data-early="open"
                  class={styles.loadFileInput}
                  accept=".svg,image/svg+xml"
                />
                <Rippler />
              </label>
            </li>
            <li>
              <label class={styles.menuInput}>
                <MenuIcon icon={pasteIcon} />
                <span class={styles.inputArea}>
                  <textarea
                    ref={pasteInputRef}
                    class={styles.pasteInput}
                    data-early="paste"
                    onInput={onPasteInput}
                  />
                  <span class={styles.labelText}>Paste markup</span>
                </span>
                <Spinner show={pasteSpinner} />
                <Rippler />
              </label>
            </li>
            <li>
              <button
                onClick={onDemoClick}
                data-early="demo"
                class={styles.menuItem}
                type="button"
              >
                <MenuIcon icon={demoIcon} />
                <span class={styles.menuItemText}>Demo</span>
                <Spinner show={demoSpinner} />
                <Rippler />
              </button>
            </li>
            <li>
              <a
                href="https://github.com/jakearchibald/svgomg"
                class={styles.menuItem}
                target="_blank"
              >
                <MenuIcon icon={contributeIcon} />
                <span class={styles.menuItemText}>Contribute</span>
                <Rippler />
              </a>
            </li>
          </ul>
          <Show when={unseen}>
            {(entries) => (
              <section class={styles.changelog}>
                <h2>Updated!</h2>
                <ul>
                  {entries.flatMap((entry) =>
                    entry.changes.map((change) => <li>{change}</li>),
                  )}
                </ul>
              </section>
            )}
          </Show>
        </nav>
      </div>
    </div>
  );
};

export { MainMenu as default };
