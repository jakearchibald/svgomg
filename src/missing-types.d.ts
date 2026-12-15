declare module '*.module.css' {
  const classes: { readonly [key: string]: string };
  export = classes;
}

/** SVGO's version, injected by vite.config.ts. */
declare const __SVGO_VERSION__: string;

/** Set by the inline script in index.html, for actions before the JS loads. */
declare var svgomgEarly: { demo: boolean; ready: boolean } | undefined;
