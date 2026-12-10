# ui.mermaid

Vendored [mermaid](https://mermaid.js.org/) diagram library, exposed under the
namespace `BX.UI.Mermaid` (mirrors `ui.pdfjs` / `BX.UI.Pdfjs`).

Consumers import the mermaid API and render diagrams to **static SVG** in the
parent frame:

```js
import { mermaid } from 'ui.mermaid';
```

## Several consumers on one page

mermaid keeps a single configuration and render state for the whole page. The exported `mermaid` is
a facade over the library object: its `render()`, `parse()`, `run()`, `init()` and `mermaidAPI.render()`,
`mermaidAPI.parse()`, `mermaidAPI.getDiagramFromText()` go through one page queue. The facade remembers
the config last passed to `initialize()` or `init()` (mermaid keeps it internally and reads it again,
for example to build the theme of an `%%{init}%%` directive, but cannot give it back). What a consumer assigns
to the facade, such as `parseError` or `startOnLoad`, goes to the library object.

Two things stay outside the facade. `mermaidAPI.getConfig()` and `getSiteConfig()` read the engine as it is:
while `renderDiagram()` draws, they give its config, not the consumer's. And the library's own load handler,
for a page initialized with `startOnLoad: true`, calls the library `run()` past the queue; if the page loads
while `renderDiagram()` draws, it finds `startOnLoad: false` and does not run. No consumer uses either so far.

A `postRenderCallback` of `run()` or `init()` may call the facade. The library runs it after each diagram
but does not wait for its promise, so the queue is not held while it waits for the call it made.
`run()` resolves once every callback has ended; a failed one goes to `parseError` and rejects `run()`
unless `suppressErrors` is set, as in the library.

A consumer that needs a config of its own for a single diagram, without changing what the others have set,
uses `renderDiagram()`:

```js
import { renderDiagram } from 'ui.mermaid';

const { svg } = await renderDiagram('my-diagram-1', source, { securityLevel: 'strict', theme: 'default' });
```

It draws in the page queue, restores exactly the consumers' config, including what they set with
`mermaidAPI.updateSiteConfig()` and `mermaidAPI.setConfig()` (`startOnLoad: false` when no one has called
`initialize()`, so mermaid's own load handler does not run), drops the diagram's directives and removes
the engine's scratch nodes. A config change a consumer makes while it draws takes its turn in the page queue:
it applies after the render and in call order with the renders called around it, as on a free queue.
Such a `setConfig()` or `updateSiteConfig()` returns `undefined` instead of the config, and an error it throws
is logged to the console instead of reaching the caller.

A render that takes longer than `timeout` (10 seconds by default, the fourth argument `{ timeout }`) rejects,
so the caller can keep the source. mermaid cannot stop a render, and until it ends it writes the engine's shared
state, so the queue waits for it and its result is dropped. Do not pass a diagram whose image shape loads from
a host you do not trust: while it waits for the host, no diagram of the page is drawn.

With `{ types: ['flowchart-v2', 'pie'] }` only diagrams of these types are drawn. The type is checked twice:
by `detectType()` before any parser runs (a parser may be costly by itself: the block one makes every blank block
of `space:N`), then as the `diagramType` of `parse()`, with the config of the front matter and the directives,
as mermaid draws it. A diagram of another type rejects before its layout.

The first check reads the text as the parser of `render()` gets it, not as written: mermaid first makes every
line end `\n`, takes the front matter off the start, drops the directives and the comment lines, and in the source
directives or lone `\r` can hide the type from the detectors. mermaid does not export this step
(`preprocessDiagram()`), so `src/preprocess.js` repeats it, and `test/preprocess.test.js` compares the result with
the text the engine's parser gets: run it after a mermaid upgrade. `parse()` preprocesses a text twice and
`render()` once, so a text that reads differently the second time (a front matter after a blank line, directives
that join into one when dropped) rejects as well: it would be checked as one diagram and drawn as another.

`types` costs a second parse: `parse()` tells the type, then `render()` parses the text again, as mermaid has
no call that parses and draws in one go and tells the type in between.

With `{ accepts: ({ code, frontMatter }) => boolean }` the caller checks the diagram itself, before it reaches
the engine; `false` rejects it. `code` is the text the parser of `render()` gets, `frontMatter` the YAML mermaid
reads the title and the config from, `null` without one. A check of the source as written can be passed around:
a directive inside a word joins the word back once mermaid drops it, and a directive that opens in the front
matter ends with it, as mermaid takes the front matter off first.

## How to build a new version of mermaid?

chef emits an IIFE bundle, which cannot code-split mermaid's lazily-imported
diagram modules. So we first flatten the full `mermaid` package into a single
self-contained ESM file with esbuild, then let chef bundle that file:

```shell
cd ui/install/js/ui/mermaid
npm install                 # pulls mermaid + esbuild into node_modules
npm run vendor              # -> src/mermaid.bundle.mjs (no dynamic imports)
chef build ui.mermaid     # -> dist/mermaid.bundle.js
```

mermaid will be inside namespace: `BX.UI.Mermaid`.

## Third-party licenses

The bundle inlines mermaid **and all of its dependencies** (d3, dagre, cytoscape,
dompurify, katex, …), all under permissive licenses (MIT / ISC / BSD-3-Clause /
Apache-2.0 / MPL-2.0). These licenses require keeping the original copyright and
license texts in what we redistribute, so the `vendor` step uses
`--legal-comments=eof`: esbuild collects every bundled package's notice and
appends it to the end of the file (kept even when minified). chef carries it
through to `dist/`.

The bundled third-party software is also registered in the platform copyright
registry — `Copyright::getMainThirdParty()` in `main/lib/UI/Copyright.php` — so it
shows up on the admin "About / Licenses" page (`bitrix/admin/copyright.php`).
Update that list after any mermaid upgrade that adds or drops a dependency.
