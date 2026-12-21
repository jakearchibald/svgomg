import { input } from '../state/app';
import { showToast } from '../state/toasts';

/**
 * Registers the service worker, and handles updates: if the user hasn't
 * opened an image yet, the update is applied silently with a reload.
 * Otherwise they're asked, so they don't lose their work.
 */
export async function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  const firstInstall = !navigator.serviceWorker.controller;
  const registration = await navigator.serviceWorker.register('/sw.js');

  if (firstInstall) {
    // Install can finish before a statechange listener could be attached,
    // so wait for the worker to be active instead.
    navigator.serviceWorker.ready.then(() =>
      showToast('Ready to work offline'),
    );
  }

  const onWaiting = async (worker: ServiceWorker) => {
    if (input.peek()) {
      const action = await showToast('Update available', {
        actions: ['Reload'],
        duration: 30000,
      });
      if (action !== 'Reload') return;
    }
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => location.reload(),
      { once: true },
    );
    worker.postMessage('skipWaiting');
  };

  const track = (worker: ServiceWorker) => {
    worker.addEventListener('statechange', () => {
      // Without a controller, this is the first install rather than an
      // update. Later updates in this tab are offered, since the first worker
      // claims the page when it activates.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        onWaiting(worker);
      }
    });
  };

  if (registration.waiting) {
    onWaiting(registration.waiting);
  }
  if (registration.installing) track(registration.installing);
  registration.addEventListener('updatefound', () => {
    if (registration.installing) track(registration.installing);
  });
}
