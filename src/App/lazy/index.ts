import './fonts.css';

export { default as Optimizer } from './Optimizer';
export { warmSVGOWorker } from '../../svgo';
export { initServiceWorker } from '../../sw/register';

/**
 * Fetches the code font (latin subset), used by the code view, the settings
 * inputs, and code in the settings' text, so it's ready before the interface
 * first shows.
 */
export function warmFonts() {
  document.fonts.load('1em Inconsolata', 'a').catch(() => {});
}
