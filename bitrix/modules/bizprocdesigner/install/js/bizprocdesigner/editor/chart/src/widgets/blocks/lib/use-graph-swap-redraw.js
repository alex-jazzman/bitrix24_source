import { computed, ref, toValue, watch, type ComputedRef } from 'ui.vue3';

type GraphSwapRedrawOptions = {
	diagramStore: {
		graphRevision: number,
		scopeBlocks: Array<{ id: string }>,
	},
	blockDiagram: {
		isBlockHidden: (blockId: string) => boolean,
	},
	highlightedBlocks: {
		highlitedBlockIds: { value: Array<string> },
		replace: (blockIds: Array<string>) => void,
	},
};

type GraphSwapRedraw = {
	isGraphDropped: ComputedRef<boolean>,
};

/**
 * The canvas measures the ports of a node once, when it mounts them, and a swapped graph comes with the
 * very ids of the nodes already drawn: a node kept mounted keeps its ports where they were, and the
 * connections of a node the swap has moved end in the air. While `isGraphDropped` holds, the canvas is
 * handed an empty graph, so the next pass mounts every node anew - the way the history of the canvas
 * reverts a change of the set of nodes. Both passes go within one flush, before the browser paints.
 *
 * The store keeps the swapped graph all along: nothing the canvas is handed meanwhile reaches the draft.
 */
export function useGraphSwapRedraw(options: GraphSwapRedrawOptions): GraphSwapRedraw
{
	const { diagramStore, blockDiagram, highlightedBlocks } = options;
	const drawnGraphRevision = ref(diagramStore.graphRevision);
	const isGraphDropped = computed((): boolean => toValue(drawnGraphRevision) !== diagramStore.graphRevision);
	let selectionBeforeSwap: Array<string> = [];

	// Before the canvas takes the empty graph: it trims the selection to the graph it holds.
	watch(() => diagramStore.graphRevision, () => {
		selectionBeforeSwap = [...toValue(highlightedBlocks.highlitedBlockIds)];
	});

	watch(() => diagramStore.graphRevision, (revision: number) => {
		if (selectionBeforeSwap.length > 0)
		{
			const blockIds = new Set(diagramStore.scopeBlocks.map((block) => block.id));
			highlightedBlocks.replace(selectionBeforeSwap.filter((blockId) => {
				return blockIds.has(blockId) && !blockDiagram.isBlockHidden(blockId);
			}));
			selectionBeforeSwap = [];
		}

		drawnGraphRevision.value = revision;
	}, { flush: 'post' });

	return {
		isGraphDropped,
	};
}
