import type { FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';
import { signal, useComputed } from '@preact/signals';
import { Show } from '@preact/signals/utils';

import MainMenu from './MainMenu';
import FileDrop from './FileDrop';
import CheckeredBG from './CheckeredBG';
import Toasts from './Toasts';
import {
  darkBackground,
  input,
  openSVG,
  setBeforeOpen,
  showMenu,
} from '../state/app';

type OptimizerComponent = typeof import('./lazy/Optimizer').default;

/** Set once the optimiser's code has loaded. */
const Optimizer = signal<OptimizerComponent | null>(null);

// The main interface loads in the background while the user is on the
// menu, and warms up the SVGO worker and the code font, so they're ready when
// an SVG is opened. The prerender runs in Node, which mustn't load any of it.
if (typeof document !== 'undefined') {
  const lazy = import('./lazy').then((module) => {
    module.warmSVGOWorker();
    module.warmFonts();
    Optimizer.value = module.Optimizer;
    return module;
  });
  setBeforeOpen(() => lazy);
  if (import.meta.env.PROD) {
    lazy.then((module) => module.initServiceWorker());
  }
}

const App: FunctionComponent = () => {
  const optimizer = useComputed(() =>
    Optimizer.value && input.value ? Optimizer.value : null,
  );

  useEffect(() => {
    // Files opened from the OS, when installed (manifest file_handlers).
    if ('launchQueue' in window) {
      (window as any).launchQueue.setConsumer(
        async ({ files }: { files: FileSystemFileHandle[] }) => {
          const file = await files[0]?.getFile();
          if (file) openSVG(file, file.name);
        },
      );
    }
  }, []);

  return (
    <>
      <CheckeredBG dark={darkBackground} />
      <Show when={optimizer}>
        {(Component) => <Component inert={showMenu} />}
      </Show>
      <MainMenu />
      <FileDrop onDrop={(file) => openSVG(file, file.name)} />
      <Toasts />
    </>
  );
};

export { App as default };
