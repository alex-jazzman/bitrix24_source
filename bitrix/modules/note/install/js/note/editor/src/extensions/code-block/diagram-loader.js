import { Runtime, Type } from 'main.core';
import { trackDiagramDraw } from './mermaid-diagram';

const EXTENSION = 'note.editor.internal.component.diagram';

// Described here rather than imported: a static import of the extension would put it back into this bundle.
export type DiagramChunk = {
	buildDiagramFrame: (svg: string, contextEl?: ?HTMLElement, printSvg?: ?string) => HTMLIFrameElement,
	buildDiagramImage: (svg: string, contextEl?: ?HTMLElement) => HTMLImageElement,
	renderDiagramSource: (source: ?string, env?: { usesFrameDelivery: boolean }) => Promise<?string>,
	themeDiagramSvg: (svg: string, theme: ?string, contextEl?: ?HTMLElement) => string,
	DiagramViewport: Function,
	openDiagramFullscreen: (media: ?HTMLElement, returnFocusTo?: ?HTMLElement) => void,
};

let chunkPromise: Promise<DiagramChunk> | null = null;

function importDiagramChunk(): Promise<DiagramChunk>
{
	// `loadExtension` hands back the merged namespace of the extensions it was asked for.
	return Runtime.loadExtension(EXTENSION).then((exports: Object) => {
		if (!Type.isFunction(exports?.renderDiagramSource) || !Type.isFunction(exports?.DiagramViewport))
		{
			throw new TypeError(`${EXTENSION} extension API is not available`);
		}

		return exports;
	});
}

/**
 * The code a diagram is drawn with, loaded once for every block that asks for it.
 *
 * A failed load is dropped instead of kept: the next diagram asks again. The load counts as a draw in
 * progress, so printing waits for the code as well as for the diagrams.
 */
export function loadDiagramChunk(): Promise<DiagramChunk>
{
	if (chunkPromise === null)
	{
		chunkPromise = importDiagramChunk().catch((error: Error) => {
			chunkPromise = null;

			throw error;
		});
		trackDiagramDraw(chunkPromise);
	}

	return chunkPromise;
}
