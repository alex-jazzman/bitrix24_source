import { NoteThemeContext } from 'note.ui.theme-context';

import { loadDiagramChunk } from '../extensions/code-block/diagram-loader';

// Diagrams drawn for the table of contents and kept: a section's preview shows a few of them, a document
// rarely has more.
const TOC_DIAGRAM_CAPACITY = 24;

export type TocDiagramDrawing = {
	// The diagram's SVG, or null when the source is no diagram the engine can draw.
	render: (source: string) => Promise<string | null>,
	// The picture of a drawn diagram for a theme, as an image address.
	paint: (svg: string, theme: string, context: HTMLElement | null) => string,
	theme: () => string,
};

// FNV-1a over the characters, with the length: a key short enough to keep for a source of any size.
function hashOf(source: string): string
{
	let hash = 0x811C9DC5;
	for (let index = 0; index < source.length; index++)
	{
		hash ^= source.codePointAt(index) ?? 0;
		hash = Math.imul(hash, 0x01000193);
	}

	return `${source.length}:${(hash >>> 0).toString(16)}`;
}

function remember<T>(map: Map<string, T>, key: string, value: T): void
{
	map.delete(key);
	map.set(key, value);
	if (map.size > TOC_DIAGRAM_CAPACITY)
	{
		map.delete(map.keys().next().value);
	}
}

/**
 * Pictures of diagrams the editor has not drawn yet, drawn when a preview asks for one: by the editor's own
 * engine and its syntax gate, into the same inert image. Kept by the source and the theme, so an edited
 * source is another diagram and a theme switch repaints without another layout.
 */
export class TocDiagramPictures
{
	#drawing: TocDiagramDrawing;
	#svgs: Map<string, string | null> = new Map();
	#pictures: Map<string, string | null> = new Map();
	#pending: Map<string, Promise<void>> = new Map();

	constructor(drawing: TocDiagramDrawing)
	{
		this.#drawing = drawing;
	}

	// The picture, null for a diagram that cannot be drawn, undefined for one not drawn yet.
	pictureOf(source: string): string | null | undefined
	{
		return this.#pictures.get(this.#keyOf(source));
	}

	// Settles once the picture is known, whichever way; never rejects.
	draw(source: string, context: HTMLElement | null): Promise<void>
	{
		const theme = this.#drawing.theme();
		const hash = hashOf(source);
		const key = `${theme}|${hash}`;
		if (this.#pictures.has(key))
		{
			return Promise.resolve();
		}

		const pending = this.#pending.get(key);
		if (pending)
		{
			return pending;
		}

		const draw = this.#svgOf(hash, source)
			.then((svg: string | null) => (svg === null ? null : this.#drawing.paint(svg, theme, context)))
			.catch(() => null)
			.then((picture: string | null) => {
				remember(this.#pictures, key, picture);
				this.#pending.delete(key);
			});
		this.#pending.set(key, draw);

		return draw;
	}

	#svgOf(hash: string, source: string): Promise<string | null>
	{
		if (this.#svgs.has(hash))
		{
			return Promise.resolve(this.#svgs.get(hash) ?? null);
		}

		return this.#drawing.render(source).then((svg: string | null) => {
			remember(this.#svgs, hash, svg);

			return svg;
		});
	}

	#keyOf(source: string): string
	{
		return `${this.#drawing.theme()}|${hashOf(source)}`;
	}
}

type DiagramPainter = {
	renderDiagramSource: (source: string) => Promise<string | null>,
	buildDiagramImage: (svg: string, context: HTMLElement | null) => HTMLImageElement,
	themeDiagramSvg: (svg: string, theme: string, context: HTMLElement | null) => string,
};

// The diagram code is a chunk of its own, loaded by the first diagram drawn; a picture is painted only from an
// SVG drawn by it, so the chunk is there by then.
let painter: DiagramPainter | null = null;

function loadPainter(): Promise<DiagramPainter>
{
	return loadDiagramChunk().then((chunk: DiagramPainter) => {
		painter = chunk;

		return chunk;
	});
}

/**
 * The picture of a diagram the editor has drawn, from its SVG; empty while the diagram code is not loaded yet.
 */
export function drawnDiagramPicture(svg: string, context: HTMLElement | null): string
{
	if (painter === null)
	{
		loadPainter().catch(() => {});

		return '';
	}

	return painter.buildDiagramImage(svg, context).src;
}

export const tocDiagramPictures = new TocDiagramPictures({
	render: (source: string) => loadPainter().then((chunk: DiagramPainter) => chunk.renderDiagramSource(source)),
	paint: (svg: string, theme: string, context: HTMLElement | null) => {
		return painter ? painter.buildDiagramImage(painter.themeDiagramSvg(svg, theme, context), context).src : '';
	},
	theme: () => NoteThemeContext.get(),
});
