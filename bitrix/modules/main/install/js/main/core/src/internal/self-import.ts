/**
 * What the neighbouring extensions bundled into `core.js` import from `'main.core'`; the
 * `selfImport()` build plugin resolves the name to this file. Resolving it to `src/core.ts`, which
 * imports the neighbours, would close a cycle on the entry point.
 */
export { default as Type } from '../lib/type';
