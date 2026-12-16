import { computed, effect, signal } from '@preact/signals';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'svgomg-theme';
/** For the browser UI (theme-color). Also in index.html's inline script. */
const themeColors: Record<Theme, string> = {
  light: '#303f9f',
  dark: '#1d2350',
};

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const systemTheme = signal<Theme>(darkQuery.matches ? 'dark' : 'light');
darkQuery.addEventListener('change', (event) => {
  systemTheme.value = event.matches ? 'dark' : 'light';
});

function storedTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

/**
 * The user's choice, only while it differs from the system's, so the theme
 * follows the system again (e.g. when it switches at sunset) once they match.
 */
const chosenTheme = signal<Theme | null>(storedTheme());

export const theme = computed<Theme>(
  () => chosenTheme.value ?? systemTheme.value,
);

export function toggleTheme(): void {
  const next = theme.peek() === 'dark' ? 'light' : 'dark';
  chosenTheme.value = next === systemTheme.peek() ? null : next;
}

effect(() => {
  const chosen = chosenTheme.value;
  const root = document.documentElement;
  if (chosen) root.dataset.theme = chosen;
  else delete root.dataset.theme;

  // Each meta applies to its own system preference, so a choice overrides
  // both, and no choice puts back the one for each.
  for (const meta of document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )) {
    const forScheme = meta.media.includes('dark') ? 'dark' : 'light';
    meta.content = themeColors[chosen ?? forScheme];
  }

  try {
    if (chosen) localStorage.setItem(STORAGE_KEY, chosen);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be blocked. The choice just won't persist.
  }
});
