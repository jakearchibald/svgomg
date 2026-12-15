import { afterRender } from './afterRender';
import { prefersReducedMotion } from './motion';

interface Options {
  /**
   * View transition types, for scoping transition CSS with
   * `:active-view-transition-type()`.
   */
  types?: string[];
  update(): void;
}

/** Runs a signal update inside a view transition, where supported. */
export function startViewTransition({ update, types = [] }: Options) {
  // The transitions here are pure movement, so reduced motion skips them.
  if (!document.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }

  try {
    document.startViewTransition({
      types,
      update: async () => {
        update();
        await afterRender();
      },
    });
  } catch {
    // Browsers with view transitions but without the options object (and
    // therefore types) throw here, before calling update.
    update();
  }
}
