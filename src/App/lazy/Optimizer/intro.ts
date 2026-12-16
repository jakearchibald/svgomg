/**
 * The intro, as in 1.x: the toolbar and settings slide in when the optimiser
 * first appears (CSS animations on mount), then the first SVG fades in. The
 * fade happens once, when that SVG has rendered, and never again.
 *
 * The CSS animations only apply while the optimiser has `data-intro`, which
 * `endIntroWhenDone` removes once they've finished. Otherwise a media query
 * changing an animation (e.g. resizing across 640px) would run it again.
 */

let start: number | undefined;
let svgFaded = false;

/** Call when the optimiser mounts. */
export function startIntro(): void {
  start ??= performance.now();
}

/** Calls `end` once the intro's CSS animations within `root` have finished. */
export async function endIntroWhenDone(root: HTMLElement, end: () => void) {
  const intros = root
    .getAnimations({ subtree: true })
    .filter(
      (animation) =>
        animation instanceof CSSAnimation &&
        animation.animationName.includes('intro'),
    );
  await Promise.allSettled(intros.map((animation) => animation.finished));
  end();
}

/**
 * Fades in the first SVG to render. Returns false if that's already
 * happened.
 */
export function fadeInFirstSVG(element: HTMLElement): boolean {
  if (svgFaded) return false;
  svgFaded = true;
  // Starts after the settings have slid in, which is later at mid widths
  // (matching the delays in the Config and Toolbar CSS).
  const after = matchMedia('(min-width: 640px) and (max-width: 900px)').matches
    ? 600
    : 500;
  const now = performance.now();
  element.animate(
    { opacity: [0, 1] },
    {
      duration: 500,
      easing: 'ease-out',
      delay: Math.max(0, (start ?? now) + after - now),
      fill: 'backwards',
    },
  );
  return true;
}

/** Whether the first SVG still needs to fade in. */
export const svgIntroPending = () => !svgFaded;
