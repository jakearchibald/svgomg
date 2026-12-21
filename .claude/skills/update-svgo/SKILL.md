---
name: update-svgo
description: Update SVGOMG to a new version of SVGO, including plugin metadata, defaults, preset order and the changelog. Use when asked to update or upgrade SVGO, or when a new SVGO release is out.
---

# Updating SVGO

SVGOMG describes every SVGO plugin and param by hand in `src/svgo/plugins.ts`, so an SVGO update needs that file checking as well as the dependency bump.

1. **See what changed.** Note the current version (`pnpm list svgo`), then read SVGO's release notes for every version in between: https://github.com/svg/svgo/releases. Look for added, removed or renamed plugins and params, changed defaults, changes to preset-default (membership or order), and changes to `js2svg`, `datauri`, `floatPrecision` or `multipass`.

2. **Bump it.** `pnpm update svgo --latest`.

3. **Typecheck and test.** `pnpm typecheck && pnpm test`.
   - A typecheck error in `plugins.ts` from `definePlugin` means a param was added, removed or renamed. Update the plugin's `params`, or list it in `skippedParams` with a comment saying why (only for params that can only be functions, or that duplicate another param).
   - `plugins.test.ts` fails if a builtin plugin has no schema, a schema has no plugin, preset-default's order or membership changed, or a default doesn't behave like SVGO's own default.

4. **Check defaults even if tests pass.** For every plugin SVGO's changelog mentions, read `node_modules/svgo/plugins/<name>.js` and compare the destructured defaults in `fn` with the `default` values in `plugins.ts`. Check `node_modules/svgo/lib/stringifier.js` defaults against `src/svgo/globalOptions.ts` and the `js2svgDefaults` in `src/svgo/config.ts`.

5. **Check new plugins' UI.** Give new plugins a human `title`, a tidied `description`, param labels and help text, with code marked in backticks (see CLAUDE.md). Plugins that do nothing without params need `validate`. Union-typed params need a `toSVGOParams` converter (see `convertColors.currentColor` for the pattern).

6. **Check the data URI encoder.** If SVGO changes `encodeSVGDatauri` (`node_modules/svgo/lib/svgo/tools.js`), mirror it in `src/svgo/datauri.ts`.

7. **Stored settings.** `src/state/persist.ts` drops stored values that no longer fit the schema, so removed or retyped params are safe. A renamed param loses the user's setting; that's acceptable.

8. **Changelog.** Add an entry at the top of `src/changelog.ts` with a new unique `id`, e.g. "Updated to SVGO 4.2", plus any user-visible changes like new plugins or options.

9. **Verify.** `pnpm typecheck && pnpm test && pnpm build`, then `pnpm dev`, open the Demo, and check that the menu shows the new version and that the new or changed plugins work.
