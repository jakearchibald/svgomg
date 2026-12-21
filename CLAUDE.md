# SVGOMG

SVGO's missing GUI: open an SVG, toggle and configure every SVGO option, and see the result and its size live. Everything runs in the browser. It's hosted at svgomg.jakearchibald.com as static assets on Cloudflare Workers, with no Worker script. `plan.md` holds the design and the decisions behind it, so check it before changing behaviour. The previous version (SVGOMG 1.x, gulp + vanilla JS) is on the `main` branch.

## Commands

- `pnpm dev`: Vite dev server. It renders on the client only; the prerender only happens in builds.
- `pnpm typecheck`, `pnpm test` (Vitest: `src/**/*.test.ts`), `pnpm build` (to `dist/`, prerendered).
- `pnpm preview`: build, then serve `dist/` with `wrangler dev`, which applies `public/_headers` like production.
- `pnpm release`: build and deploy with wrangler. Set `CF_BEACON_TOKEN` to include Cloudflare Web Analytics.
- `make -C codecs/brotli`: rebuilds `src/compress/brotli-size.wasm` with emscripten. The built file is committed, so this is only needed when changing `size.c` or the brotli version.
- Use pnpm, never npm or npx. `devEngines` makes npm fail.

Run typecheck, test and build before saying a change is done.

## Requirements and decisions (from the user)

- Aimed at developers, so modern browser features are fine. Prefer platform features to hand-rolled code.
- **Browser support:** Newly available Baseline features are fine. Features in fewer engines are OK as progressive enhancement, with small fallbacks only (no polyfills).
- Use the `modern-web-guidance` skill for HTML, CSS and client-side JS work.
- Expose every SVGO option, including plugin params. Plugin options expand inline under each plugin's toggle.
- Size can be measured with no compression, gzip or brotli. gzip uses `CompressionStream`. brotli uses `CompressionStream` where supported, else our wasm encoder (quality 11). The default is brotli where `CompressionStream` supports it and gzip elsewhere, so the wasm (about 210kB) only loads if chosen; the choice is only stored if it differs from that default.
- The preview can parse the SVG as HTML (as if inlined; the default) or XML (as an SVG file). They differ, e.g. on namespace prefixes.
- Code view: Prism with the Okaidia-style colours from 1.x. Long lines wrap, keeping their indentation, and copying keeps the indentation.
- Preact with signals. Avoid reading `.value` during render: pass signals straight to text and attributes, and use `Show`/`For` from `@preact/signals/utils` or a small child component when structure depends on a signal.
- A static prerender gives a usable page before JS: the full menu, where Open SVG (native file input) and Paste work, and Demo clicks are recorded by an inline script in `index.html`. `MainMenu` picks all three up when its JS starts.
- Loading happens in three phases: the HTML with inline CSS (first render, already interactive); one `shell` JS file with Preact, signals and the menu; then the main interface (`App/lazy/`), the SVGO worker and the code font, all fetched in the background while the menu is showing.
- Offline via a service worker. Cloudflare Web Analytics.

## Architecture

- `src/svgo/`: everything about SVGO.
  - `schemaTypes.ts` + `plugins.ts`: hand-written metadata for every builtin plugin and its params (SVGO has no runtime schema). `definePlugin` checks param names against SVGO's types, so a typecheck fails if SVGO adds, renames or removes a param. `plugins.test.ts` checks the list against `builtinPlugins` and that the defaults behave like SVGO's. In titles, param labels and descriptions, mark code with backticks ("Removes `<style>` elements."), which the UI shows as `<code>` (`Config/Prose`). Option and list field labels are plain text, without backticks. Use the `update-svgo` skill when updating SVGO.
  - `globalOptions.ts`: top-level options (multipass, some of js2svg, and the default number and transform precisions, which plugins' precision params inherit) described the same way. Indent (2 spaces) and line endings (LF) are fixed, and data URI output isn't offered.
  - `config.ts`: `SettingsSnapshot` (plain JSON of every setting) → SVGO config, and → an `svgo.config.mjs` (preset-default + overrides, only non-default values).
  - `svgo.worker.ts`: runs SVGO. `index.ts` is the page-side API.
- `src/state/`: module-level signals.
  - `settings.ts`: one signal per setting, persisted to localStorage as a diff from the defaults (`persist.ts`), so new SVGO defaults reach users.
  - `app.ts`: the input, menu state, and `openSVG`.
  - `optimize.ts`: effects that derive dimensions, the optimised result and compressed sizes, with small caches. Only loaded with the lazy optimiser chunk.
- `src/highlight/`: Prism in a worker. `lines.ts` turns the token stream into per-line HTML (indent and content cells, plus a hidden copy of the indent for the clipboard), grouped into `content-visibility` chunks. The matching CSS is in `App/lazy/Optimizer/Code/styles.module.css`; the colours are in `prism-theme.css`.
- `src/compress/`: compressed sizes. `brotli-size.wasm` is Google's encoder only, built by `codecs/brotli`, loaded without Emscripten glue.
- `src/App/`: the UI. Everything statically imported from `src/main.tsx` is bundled into one `shell` file (a `codeSplitting` group in `vite.config.ts`). `App/lazy/` is the main interface, loaded in the background after the shell starts; keep heavy or interface-only code (and its CSS, like the code font) there. The prerender (`src/prerender.tsx`, run by `@preact/preset-vite`) renders `App` in Node and shares the shell chunk, so module-level code in the shell (including `main.tsx`) must not touch the DOM; anything browser-only is behind `typeof document` or in the lazy chunk.
- `lib/`: Vite plugins: the manifest (hashed icons, `file_handlers`), `htmlPlugin` (inlines the shell's CSS into the HTML and minifies inline scripts), the service worker (`src/sw/sw.js` plus the build's file list, after `htmlPlugin` has removed the inlined CSS), and analytics.
- `public/_headers`: hashed `/assets/*` are immutable; everything else is `no-cache`.

## Testing in the browser

- Load the app and click Demo, or drive it from the page: `const app = await import('/src/state/app.ts'); await app.openSVG('<svg…>', 'x.svg')`. Settings are in `/src/state/settings.ts`. After a hot update, a devtools `import()` can get a different module instance from the app's, so reload first.
- The service worker only registers in builds; test it with `pnpm preview`.
- Stop dev servers when finished.

## Conventions

- **Comments** say why. Plain, direct English, British spelling in prose (identifiers like `color` follow the web platform).
- Erasable TypeScript only: no enums (use `as const` objects) and no parameter properties. `verbatimModuleSyntax` is on, so use `import type` for types.
- CSS modules for components (`*.module.css`, camelCase class names). Use `:global(.x)` per selector; a `:global { … }` block is silently dropped.
- UI text centred in a box (buttons, rows, pills, tabs) uses `text-box: trim-both cap alphabetic`, so it's centred on what's visible. It doesn't inherit and doesn't reach text directly inside a grid or flex container, so put it on the element holding the text (wrap the text in a span if needed). Give padding-sized boxes an explicit height (e.g. `height: calc(1lh + 8px)`) so they're the same size in browsers without it, and don't trim text that clips vertically (`overflow: hidden`), or descenders get cut off.
- Example IDs and class names in the UI (placeholders, help text) and docs are kebab-case, like `element-id` and `element-class`, never camelCase. (CSS module class names in our own code are camelCase, so they can be used as `styles.fooBar`.)
- Prettier with single quotes.
