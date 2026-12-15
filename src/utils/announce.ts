let region: HTMLElement | undefined;

/**
 * Has screen readers announce a message, politely, without moving focus.
 *
 * Uses `ariaNotify()` where supported. Otherwise it uses one shared, visually
 * hidden live region, so there's a single place announcements come from.
 */
export function announce(message: string) {
  if ('ariaNotify' in document) {
    (document as Document & { ariaNotify(message: string): void }).ariaNotify(
      message,
    );
    return;
  }

  if (!region) {
    region = document.createElement('div');
    region.setAttribute('role', 'status');
    region.style.cssText =
      'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;';
    document.body.append(region);
  }

  // Clearing first, and setting the text a moment later, means a repeated
  // message is announced again, and the region exists before its text changes.
  const target = region;
  target.textContent = '';
  setTimeout(() => {
    target.textContent = message;
  }, 100);
}
