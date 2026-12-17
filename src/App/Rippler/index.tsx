import type { FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import * as styles from './styles.module.css';
import { animateFrom } from '../../utils/animate';
import { prefersReducedMotion } from '../../utils/motion';

/**
 * A press ripple for its parent element. Put it inside the button, link or
 * label, rather than around it, so it doesn't change the layout and takes the
 * parent's shape (it inherits the border radius).
 */
const Rippler: FunctionComponent = () => {
  const ripplerRef = useRef<HTMLSpanElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const rippler = ripplerRef.current!;
    const ripple = rippleRef.current!;
    const target = rippler.parentElement!;

    /** Set while handling a click, until the next task. */
    let rippling = false;

    // On click rather than pointerdown, since a touch that turns into a
    // scroll starts with a pointerdown but never becomes a click.
    function onClick(event: MouseEvent) {
      // Keyboard clicks have no pointer position.
      if (event.detail === 0) return;
      // Clicking a label sends a second click to its control, which bubbles
      // back up through the label in the same task. Only ripple once.
      if (rippling) return;
      rippling = true;
      setTimeout(() => (rippling = false));
      // The ripple is decoration; the element's own states show the press.
      if (prefersReducedMotion()) return;
      const control =
        target instanceof HTMLLabelElement ? target.control : target;
      if (control?.matches(':disabled, [aria-disabled="true"]')) return;
      // The ripple is positioned within the target. Many of them reset their
      // styles with `all: unset`, so a stylesheet rule can't be relied on.
      if (getComputedStyle(target).position === 'static') {
        target.style.position = 'relative';
      }

      const { left, top, width, height } = rippler.getBoundingClientRect();
      const x = event.clientX - left;
      const y = event.clientY - top;
      const endRadius = Math.hypot(
        Math.max(x, width - x),
        Math.max(y, height - y),
      );

      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.style.setProperty('--size', `${endRadius * 2}px`);

      animateFrom(ripple, { scale: 0 }, { duration: 250, easing: 'ease' });
      animateFrom(
        ripple,
        { opacity: 0.15 },
        { duration: 300, easing: 'ease-in-out', delay: 150 },
      );
    }

    target.addEventListener('click', onClick);
    return () => target.removeEventListener('click', onClick);
  }, []);

  return (
    <span ref={ripplerRef} class={styles.rippler} aria-hidden="true">
      <span ref={rippleRef} class={styles.ripple} />
    </span>
  );
};

export { Rippler as default };
