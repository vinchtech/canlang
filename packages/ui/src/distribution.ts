/** Producer-owned compiled module inventory for portable Worker staging. */
export const distribution = {
  modules: new URL('./', import.meta.url),
  browser: new URL('../browser/', import.meta.url),
  /** Local preview only; excluded from the release browser manifest. */
  development: new URL('../development/', import.meta.url),
} as const;
