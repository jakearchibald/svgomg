import { prefersReducedMotion } from './motion';

const running = new WeakMap<HTMLDetailsElement, Animation>();

/**
 * Opens or closes a <details> whose summary is hidden, animating its height.
 * Closing keeps it open until the animation ends, so the content stays
 * visible. Interrupting an animation reverses it from where it got to.
 *
 * This animates the details element rather than `::details-content`: with
 * the summary hidden they're the same box, and Firefox (as of version 156)
 * doesn't support `::details-content` in `element.animate()`.
 */
export function setDetailsOpen(details: HTMLDetailsElement, open: boolean) {
  const previous = running.get(details);
  if (prefersReducedMotion()) {
    previous?.cancel();
    details.open = open;
    return;
  }

  const height = () => details.getBoundingClientRect().height;
  // Measured before cancelling, which jumps to the end state.
  const from = details.open ? height() : 0;
  previous?.cancel();

  details.open = true;
  const to = open ? height() : 0;
  const animation = details.animate(
    // Clipped only while animating, so focus rings aren't cut off otherwise.
    { height: [`${from}px`, `${to}px`], overflow: ['clip', 'clip'] },
    {
      duration: 250,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
      // Holds the collapsed state until it's closed for real.
      fill: open ? 'none' : 'forwards',
    },
  );
  running.set(details, animation);

  animation.addEventListener('finish', () => {
    running.delete(details);
    if (!open) {
      details.open = false;
      animation.cancel();
    }
  });
}
