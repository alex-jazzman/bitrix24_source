import mermaidApi from './mermaid.bundle.mjs';
import { createIsolatedMermaid } from './isolation';

// Vendored mermaid library, exposed under BX.UI.Mermaid (mirrors BX.UI.Pdfjs).
//
// mermaid.bundle.mjs is a single self-contained ESM build of the full
// `mermaid` package (all diagram types, no dynamic-import chunks), produced from
// node_modules with esbuild — see README.md for the regen command. The pre-bundle
// step is needed because chef emits an IIFE, which cannot code-split mermaid's
// lazily-imported diagram modules.
//
// Rendering runs in the parent frame and yields static SVG, so the markdown viewer
// can inject diagrams into its no-scripts sandboxed iframe.
//
// The exported `mermaid` is a facade over the library object: render(), parse(), run(), init() and
// mermaidAPI.render()/parse()/getDiagramFromText() of every consumer go through one page queue, and a config
// change made during renderDiagram() takes its turn in it after the render, so renderDiagram() can draw
// with a config of its own and restore the consumers' one exactly. Everything else is the library object itself.
const isolated = createIsolatedMermaid(mermaidApi);

export const mermaid = isolated.mermaid;
export const renderDiagram = isolated.renderDiagram;
