import './index.css';
import { hydrate, render } from 'preact';
import App from './App';

// The build bundles this with the modules the prerender uses, so it can be
// evaluated in Node, where there's no document.
if (typeof document !== 'undefined') {
  const root = document.getElementById('app')!;
  // Builds are prerendered (see prerender.tsx), but the dev server isn't.
  if (root.firstChild) hydrate(<App />, root);
  else render(<App />, root);
}
