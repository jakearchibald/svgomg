import type { FunctionComponent } from 'preact';

/**
 * Text from the plugin metadata, where code is marked with backticks, as in
 * Markdown: "Removes `<style>` elements."
 */
const Prose: FunctionComponent<{ text: string }> = ({ text }) => (
  <>
    {text
      .split('`')
      .map((part, i) => (i % 2 ? <code>{part}</code> : part || null))}
  </>
);

/** The text without its code markers, for searching. */
const plainText = (text: string) => text.replaceAll('`', '');

export { Prose as default, plainText };
