import { nextTick, toValue } from 'ui.vue3';

import { useBlockDiagram } from './block-diagram';
import { useContextMenu } from './context-menu';
import { useGroupSelectionBounds } from './group-selection-bounds';
import { useGroupable } from './groupable';
import { useHighlightedBlocks } from './highlighted-blocks';
import {
	getSelectionContainerRect as buildSelectionContainerRect,
	modelBlockRect,
	rectsOverlap,
	toSearchRect,
	type ContainerMinSize,
	type PaddingConfig,
} from '../utils';
import { type DiagramBlock, type DiagramBlockId, type Rect } from '../types';

export const SELECTION_CONTAINER_STATUS = Object.freeze({
	CREATED: 'created',
	OCCUPIED: 'occupied',
	UNAVAILABLE: 'unavailable',
});

export type SelectionContainerResult = {
	status: 'created',
	block: DiagramBlock,
	containedBlockIds: DiagramBlockId[],
} | {
	status: 'occupied',
	containerIds: DiagramBlockId[],
} | {
	status: 'unavailable',
};

export type UseSelectionContainerOptions = {
	minSize?: ContainerMinSize,
	padding?: number | PaddingConfig,
	defaultBlockSize?: ContainerMinSize,
	isContainerBlock?: (block: DiagramBlock) => boolean,
	// The container to create may overlap other overlapping containers (see the `overlapping` prop of
	// `Groupable`): only rigid containers then occupy the area.
	overlapping?: boolean,
};

export type UseSelectionContainer = {
	getSelectionContainerRect: () => Rect | null,
	findOverlappingContainerIds: (rect: Rect) => DiagramBlockId[],
	createContainerFromSelection: (buildBlock: (rect: Rect) => DiagramBlock) => SelectionContainerResult,
};

const ZERO_MIN_SIZE: ContainerMinSize = Object.freeze({ width: 0, height: 0 });
const DEFAULT_BLOCK_SIZE: ContainerMinSize = Object.freeze({ width: 150, height: 100 });

function blockModelRect(block: DiagramBlock): Rect | null
{
	const source = toValue(block);

	return modelBlockRect(toValue(source?.position), toValue(source?.dimensions));
}

function isRectInside(inner: Rect, outer: Rect): boolean
{
	return inner.x >= outer.x
		&& inner.y >= outer.y
		&& inner.x + inner.width <= outer.x + outer.width
		&& inner.y + inner.height <= outer.y + outer.height;
}

/**
 * Wraps the current selection into a container block the consumer builds. The rectangle is the
 * visible selection frame grown to the minimum size; the consumer decides what a container is,
 * since the registry of containers misses blocks that have never been mounted.
 */
export function useSelectionContainer(options: UseSelectionContainerOptions = {}): UseSelectionContainer
{
	const {
		minSize = ZERO_MIN_SIZE,
		padding = 0,
		defaultBlockSize = DEFAULT_BLOCK_SIZE,
		overlapping = false,
	} = options;

	const {
		blocks,
		blocksRectMap,
		blockIntersections,
		highlitedBlockIds,
		isDisabledBlockDiagram,
		addBlock,
	} = useBlockDiagram();
	const { closeContextMenu } = useContextMenu();
	const highlightedBlocks = useHighlightedBlocks();
	const { isGroupableBlock, isOverlappingBlock } = useGroupable();
	const isContainerBlock = options.isContainerBlock
		?? ((block: DiagramBlock): boolean => isGroupableBlock(block.id));

	const { selectionBounds } = useGroupSelectionBounds({
		blocks,
		selectedIds: highlitedBlockIds,
		blocksRectMap,
		defaultBlockSize,
	});

	function getSelectionContainerRect(): Rect | null
	{
		return buildSelectionContainerRect(toValue(selectionBounds), toValue(padding), toValue(minSize));
	}

	function searchBlocks(rect: Rect): DiagramBlock[]
	{
		return blockIntersections.search(toSearchRect(rect)).map((block: DiagramBlock) => toValue(block));
	}

	// Strict overlap: a container that only touches the rectangle by an edge leaves it free.
	function findOverlappingContainerIds(rect: Rect): DiagramBlockId[]
	{
		return searchBlocks(rect)
			.filter((block: DiagramBlock): boolean => {
				if (!isContainerBlock(block))
				{
					return false;
				}

				if (toValue(overlapping) && isOverlappingBlock(block.id))
				{
					return false;
				}

				const blockRect = blockModelRect(block);

				return blockRect !== null && rectsOverlap(rect, blockRect);
			})
			.map((block: DiagramBlock): DiagramBlockId => block.id)
		;
	}

	// The capture rule of a container, asked of the rectangle before the container exists.
	function collectContainedBlockIds(rect: Rect, containerId: DiagramBlockId): DiagramBlockId[]
	{
		return searchBlocks(rect)
			.filter((block: DiagramBlock): boolean => {
				if (block.id === containerId || isContainerBlock(block))
				{
					return false;
				}

				const blockRect = blockModelRect(block);

				return blockRect !== null && isRectInside(blockRect, rect);
			})
			.map((block: DiagramBlock): DiagramBlockId => block.id)
		;
	}

	// The history snapshot is taken by the addBlock hook: one creation is one undo step.
	function createContainerFromSelection(buildBlock: (rect: Rect) => DiagramBlock): SelectionContainerResult
	{
		const rect = toValue(isDisabledBlockDiagram) ? null : getSelectionContainerRect();

		if (rect === null)
		{
			return { status: SELECTION_CONTAINER_STATUS.UNAVAILABLE };
		}

		const containerIds = findOverlappingContainerIds(rect);

		if (containerIds.length > 0)
		{
			return { status: SELECTION_CONTAINER_STATUS.OCCUPIED, containerIds };
		}

		const block = buildBlock(rect);
		const containedBlockIds = collectContainedBlockIds(rect, block.id);

		addBlock(block);
		closeContextMenu();
		void nextTick(() => {
			highlightedBlocks.replace([block.id]);
		});

		return { status: SELECTION_CONTAINER_STATUS.CREATED, block, containedBlockIds };
	}

	return {
		getSelectionContainerRect,
		findOverlappingContainerIds,
		createContainerFromSelection,
	};
}
