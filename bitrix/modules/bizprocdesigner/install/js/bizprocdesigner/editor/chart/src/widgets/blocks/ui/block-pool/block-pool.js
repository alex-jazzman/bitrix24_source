import { Loc, Type } from 'main.core';
import { Groupable, ResizableBlock, useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { toValue } from 'ui.vue3';
import { type MenuItemOptions } from 'ui.vue3.components.menu';

import {
	BlockContainer,
	BLOCK_LAYOUT_SLOT_NAMES,
	PoolLane,
	type PoolLaneTitleEditService,
	poolLaneTitle,
	poolLaneTitleEditServices,
} from '../../../../entities/blocks';
import {
	DeleteBlockIconBtn,
	EditNodeTitle,
	UpdatePublishedStatusLabel,
} from '../../../../features/blocks';
import { useDiagramA11yStore } from '../../../../features/diagram-a11y';
import {
	CHROME_TOP,
	LANE_HIGHLIGHT_DURATION,
	PoolLaneResizeHandle,
	canEditPoolLanes,
	createLaneHeightsAfterPoolResize,
	insertLineY,
	laneDeleteTakesPool,
	laneHeights,
	minPoolHeight,
	poolEdgeBounds,
	poolMemberIds,
	useLaneDropTarget,
	useLaneHighlight,
	useLaneReorder,
	useLaneResize,
	useActivePoolLane,
	usePoolLanes,
} from '../../../../features/pool-lanes';
import { IconDivider } from '../../../../shared/ui';
import { BlockLayoutWidget } from '../block-layout/block-layout';

import { type Block } from '../../../../shared/types';

import { BlockMediator } from '../../lib';

import './block-pool.css';

type Props = {
	block: Block,
};

type Setup = {
	blockLayoutSlotNames: { [string]: string },
	blockMediator: BlockMediator,
	diagramA11y: Object,
	backgroundColor: string,
	borderColor: string,
	minWidth: number,
	highlightedLane: ?{ blockId: string, laneId: string },
	dropLaneHighlight: (blockId: string) => void,
	dropTargetLanes: Array<{ blockId: string, laneId: string, index: number }>,
	renameLane: (pool: Block, laneIndex: number, title: string) => Promise<void>,
	previewY: ?number,
	resizedBoundary: ?{ blockId: string, boundaryIndex: number },
	reorderPreview: ?{ blockId: string, laneId: string, slot: number },
	startReorder: (event: MouseEvent, pool: Block, laneId: string) => void,
	laneRefs: Map<string, Object>,
	diagramBlocks: Array<Block>,
	canvasRoot: Object,
	zoom: number,
	resizingBlock: ?Block,
	resolvePoolMembers: (pool: Block, blocks: Array<Block>) => Array<string>,
	resolveEdgeBounds: (pool: Block) => { left?: number, top?: number, right?: number, bottom?: number },
};

type LaneBoundary = {
	index: number,
	offsetTop: number,
};

// One surface for every pool: unlike the backdrop, a pool offers no colour palette of its own.
const POOL_BACKGROUND_COLOR = 'var(--ui-color-bg-content-primary)';
const POOL_BORDER_COLOR = 'var(--ui-color-designer-bp-rules-grey-stroke)';

// The floor of the resize across: kept above the 200px min-width of the block container, or a pool
// dragged narrower would keep rendering at 200px while the model holds the smaller width. The floor
// of the height depends on the number of lanes and belongs to the pool-lanes feature.
const POOL_MIN_WIDTH = 352;

const TITLE_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_TITLE_ARIA_LABEL';
// The trash says what the cross of the only empty lane says: both delete the pool.
const DELETE_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETE_POOL_ARIA_LABEL';
const MENU_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_MENU_ARIA_LABEL';
const LANE_DELETE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETE_ARIA_LABEL';

// The caption of a lane carries the lane, not the pool (pool-lane.js).
const LANE_TITLE_SELECTOR = '.editor-chart-pool-lane__title';

// Asked before the action: the element it started from may be gone with the lane by its end.
function isStartedInCanvas(root: ?HTMLElement, opener: ?Element): boolean
{
	if (!(root instanceof HTMLElement) || !(opener instanceof Element))
	{
		return false;
	}

	return root.contains(opener) || opener === document.body
		|| opener.closest('.popup-window, .menu-popup') !== null;
}

function returnToCanvasAfterLaneAction(root: ?HTMLElement, startedInCanvas: boolean): void
{
	const active = document.activeElement;
	if (startedInCanvas && (root.contains(active) || active === document.body || active?.closest?.('.popup-window')))
	{
		root.focus({ preventScroll: true });
	}
}

// @vue/component
export const BlockPool = {
	name: 'BlockPool',
	components: {
		Groupable,
		ResizableBlock,
		BlockContainer,
		BlockLayoutWidget,
		DeleteBlockIconBtn,
		EditNodeTitle,
		IconDivider,
		PoolLane,
		PoolLaneResizeHandle,
		UpdatePublishedStatusLabel,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
	},
	setup(props: Props): Setup
	{
		const { highlightedLane, dropLaneHighlight } = useLaneHighlight();
		const { dropTargetLanes } = useLaneDropTarget();
		const { renameLane } = usePoolLanes();
		const { previewY, resizedBoundary } = useLaneResize();
		const { reorderPreview, startReorder } = useLaneReorder();
		const { blocks: diagramBlocks, blockDiagramRef, zoom, resizingBlock } = useBlockDiagram();
		const activePoolLane = useActivePoolLane();

		return {
			blockLayoutSlotNames: BLOCK_LAYOUT_SLOT_NAMES,
			blockMediator: new BlockMediator(),
			diagramA11y: useDiagramA11yStore(),
			backgroundColor: POOL_BACKGROUND_COLOR,
			borderColor: POOL_BORDER_COLOR,
			minWidth: POOL_MIN_WIDTH,
			highlightedLane,
			dropLaneHighlight,
			dropTargetLanes,
			renameLane,
			previewY,
			resizedBoundary,
			reorderPreview,
			startReorder,
			// The lanes by id: a deletion hands the focus to a neighbour, and the place of a lane shifts.
			laneRefs: new Map(),
			diagramBlocks,
			canvasRoot: blockDiagramRef,
			zoom,
			activePoolLane,
			resizingBlock,
			// The pool carries the activities listed in its lanes on top of what lies inside it, whether
			// or not the lanes may be edited: a move writes no list, and without its members the
			// reconciliation after the gesture would strike out every listed activity left behind.
			resolvePoolMembers: poolMemberIds,
			// Asked once as an edge of the pool is pressed, so the actions placed since the mount count too.
			resolveEdgeBounds: (pool: Block) => poolEdgeBounds(pool, toValue(diagramBlocks) ?? []),
		};
	},
	computed: {
		contextMenuItems(): Array<MenuItemOptions>
		{
			return this.blockMediator.getPoolBlockMenuOptions(this.block);
		},
		// a phrase that failed to load comes back as null, and the title prop takes a string
		// The cross of the only empty lane deletes the pool, by the verdict the deletion itself gives.
		crossDeletesPool(): boolean
		{
			return this.poolLanes.length === 1 && laneDeleteTakesPool(this.block, this.diagramBlocks ?? []);
		},
		// the name the user gave the pool; an empty one falls back to the node type, as deletePool() says it
		poolName(): string
		{
			return this.block.activity?.Properties?.Title || this.block.node?.title || '';
		},
		titleAriaLabel(): string
		{
			return Loc.getMessage(TITLE_ARIA_LABEL_MESSAGE_ID) ?? '';
		},
		// The buttons above the block are named by the pool, as those of its lanes are by the lane:
		// read one after another, the buttons of several pools are told apart by nothing else.
		deleteAriaLabel(): string
		{
			return Loc.getMessage(DELETE_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.poolName }) ?? '';
		},
		menuAriaLabel(): string
		{
			return Loc.getMessage(MENU_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.poolName }) ?? '';
		},
		// a pool saved before the lanes existed comes back without them
		poolLanes(): Array<Object>
		{
			return this.block.node?.poolLanes ?? [];
		},
		// one menu per lane, addressed by its place in the pool: a lane knows where it sits, a pool
		// does not know which of its lanes was clicked; the delete item is named as the cross of the lane is
		laneMenuItems(): Array<Array<MenuItemOptions>>
		{
			return this.poolLanes.map((lane, index) => {
				const items = this.blockMediator.getPoolLaneMenuOptions(this.block, index, this.onLaneMoved);
				if (items.length === 0)
				{
					return items;
				}

				return [
					...items,
					{
						id: 'deleteLane',
						text: (this.crossDeletesPool
							? Loc.getMessage(DELETE_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.poolName })
							: Loc.getMessage(LANE_DELETE_MESSAGE_ID, { '#TITLE#': poolLaneTitle(lane, index) })
						) ?? '',
						onclick: () => {
							void this.onLaneDelete(lane.id);
						},
					},
				];
			});
		},
		// The heights the lanes are drawn by, reconciled with the height of the block: saved heights that
		// do not add up to it, as a resize the lanes did not follow leaves them, are not the picture.
		laneHeightPreview(): (nextTop: number, nextBottom: number) => Array<number>
		{
			return createLaneHeightsAfterPoolResize(this.block, this.diagramBlocks ?? []);
		},
		laneHeights(): Array<number>
		{
			const staged = this.resizingBlock;
			if (staged?.id === this.block.id && staged.dimensions.height !== this.block.dimensions.height)
			{
				return this.laneHeightPreview(
					staged.position.y,
					staged.position.y + staged.dimensions.height,
				);
			}

			return laneHeights(this.block);
		},
		/**
		 * The inner boundaries, each with the heights of the lanes above it: one less than the lanes,
		 * since the bottom edge of the last one is the edge of the pool itself.
		 */
		laneBoundaries(): Array<LaneBoundary>
		{
			let offsetTop = 0;

			return this.laneHeights.slice(0, -1).map((height, index) => {
				offsetTop += height;

				return { index: index + 1, offsetTop };
			});
		},
		// The rule itself is asked, not the items of the menu: those empty out for reasons of their
		// own - at the ceiling of the lanes the items that add are simply not offered.
		canResizeLanes(): boolean
		{
			return canEditPoolLanes();
		},
		// A lane is carried by its caption only where there is another place to carry it to.
		canReorderLanes(): boolean
		{
			return canEditPoolLanes() && this.poolLanes.length > 1;
		},
		/**
		 * The line of the place a carried lane goes to, from the top of the layer of the handles: the
		 * layer starts where the lanes do. The line belongs to the pool the lane is carried in.
		 */
		reorderLineTop(): ?number
		{
			if (this.reorderPreview?.blockId !== this.block.id)
			{
				return null;
			}

			return insertLineY(this.block, this.reorderPreview.slot) - this.block.position.y - CHROME_TOP;
		},
		// read by the resize gesture as it starts, so a pool that gained a lane cannot be squeezed
		// down to the floor of the pool it used to be
		minHeight(): number
		{
			return minPoolHeight(this.poolLanes.length);
		},
		// One mark lives at a time, and it belongs to the pool that got the lane, not to every pool.
		highlightedLaneId(): ?string
		{
			return this.highlightedLane?.blockId === this.block.id ? this.highlightedLane.laneId : null;
		},
		// The lanes a drag aims at may lie in several pools, and lane ids repeat from pool to pool.
		dropTargetLaneIds(): Set<string>
		{
			return new Set(
				this.dropTargetLanes
					.filter((target) => target.blockId === this.block.id)
					.map((target) => target.laneId),
			);
		},
	},
	watch: {
		// A lane that leaves the pool - an undone insert, above all - takes the component off the scene
		// while the pool itself stays, so the record of its mode is dropped here: `beforeUnmount` of the
		// pool reaches only the lanes it still holds at that moment.
		poolLanes(lanes: Array<Object>, previous: Array<Object>): void
		{
			const kept = new Set(lanes.map((lane) => lane.id));

			previous.forEach((lane) => {
				if (!kept.has(lane.id))
				{
					poolLaneTitleEditServices.delete(this.block.id, lane.id);
				}
			});
		},
	},
	beforeUnmount(): void
	{
		this.dropLaneHighlight(this.block.id);
		this.poolLanes.forEach((lane) => poolLaneTitleEditServices.delete(this.block.id, lane.id));
	},
	methods: {
		// The trash goes the way of the menu item and of the cross of the only lane: one point
		// deletes the pool, announces it and moves the focus.
		deletePool(): Promise<boolean>
		{
			return this.blockMediator.deletePool(this.block);
		},
		/**
		 * The caption of a lane never moves the pool, whether or not the lane may be carried: the press
		 * has selected the pool by now, and the rest of it - the edges and the free area of the lanes -
		 * moves it as before. The bubbling of a left press stops here too, or the canvas would take it for
		 * the start of a selection frame; any other button goes on to the canvas, which pans on it.
		 */
		canStartPoolMove(event: MouseEvent): boolean
		{
			const target = Type.isElementNode(event.target) ? event.target : event.target?.parentElement;
			if (Type.isElementNode(target) && target.closest(LANE_TITLE_SELECTOR))
			{
				if (event.button === 0)
				{
					event.stopPropagation();
				}

				return false;
			}

			return true;
		},
		setLaneRef(laneId: string, lane: ?Object): void
		{
			if (lane)
			{
				this.laneRefs.set(laneId, lane);
			}
			else
			{
				this.laneRefs.delete(laneId);
			}
		},
		/**
		 * The cross leaves with its lane and takes the focus along: the focus goes to the caption of the
		 * lane that took its place, and of the one above when the bottom lane went. It moves as soon as
		 * the lane is gone from the model, not when the draft is saved: the save may take its time, and
		 * the focus would be lost meanwhile. A refusal keeps the lane and the focus on the cross, a focus
		 * that was not in the lane is not moved, and the only lane takes the pool away - the focus is then
		 * the business of `deletePool()`. A refused save brings the lane back and leaves the focus on the
		 * caption it moved to.
		 */
		async onLaneDelete(laneId: string): Promise<void>
		{
			const root = toValue(this.canvasRoot);
			const startedInCanvas = isStartedInCanvas(root, document.activeElement);
			const index = this.poolLanes.findIndex((lane) => lane.id === laneId);
			const wasSelected = this.activePoolLane.selectedLaneId.value === laneId;
			if (wasSelected)
			{
				this.activePoolLane.onLaneDeleted(this.block.id, laneId, index);
			}
			const laneElement = this.laneRefs.get(laneId)?.$el;
			const hadFocus = laneElement instanceof HTMLElement && laneElement.contains(document.activeElement);
			const takesPool = this.poolLanes.length === 1;

			// The write of the model comes before the first wait of the deletion, the save after it.
			const deletion = this.blockMediator.deletePoolLane(this.block, laneId);
			if (hadFocus && !takesPool)
			{
				await this.$nextTick();
				if (!this.poolLanes.some((lane) => lane.id === laneId))
				{
					const neighbour = this.poolLanes[Math.min(index, this.poolLanes.length - 1)];
					if (neighbour)
					{
						this.laneRefs.get(neighbour.id)?.focusTitle();
					}
				}
			}

			const outcome = await deletion;
			if (wasSelected && outcome !== 'lane-deleted')
			{
				this.activePoolLane.select(laneId);
			}

			if (wasSelected)
			{
				returnToCanvasAfterLaneAction(root, startedInCanvas);
			}
		},
		/**
		 * A lane move leaves the menu's item behind after rendering; return its focus to the canvas.
		 */
		async onLaneMoved(): Promise<void>
		{
			const root = toValue(this.canvasRoot);
			const startedInCanvas = isStartedInCanvas(root, document.activeElement);
			await this.$nextTick();
			returnToCanvasAfterLaneAction(root, startedInCanvas);
		},
		/**
		 * Every lane but the last is drawn by its own number, and the last one stretches.
		 *
		 * The service zones of a pool are stated as constants while the body is drawn by the browser,
		 * so a rounding of it may differ from `CHROME_TOP`. Numbers on every lane would then push the
		 * content past the bottom edge; the stretching last lane takes the actual remainder instead -
		 * the same rule by which the model leaves the difference to it.
		 */
		laneStyle(index: number): { [string]: string }
		{
			const isLast = index === this.laneHeights.length - 1;
			const box = isLast
				? { flex: '1 1 auto' }
				: { flex: '0 0 auto', height: `${this.laneHeights[index]}px` }
			;

			return {
				// The duration of the mark is owned by the feature; the stylesheet of the lane reads it here.
				'--editor-chart-pool-lane-highlight-duration': `${LANE_HIGHLIGHT_DURATION}ms`,
				...box,
			};
		},
		// One line at a time on the canvas, and it belongs to the boundary being dragged: every other
		// handle is given nothing to draw.
		boundaryPreviewY(boundaryIndex: number): ?number
		{
			const isResized = this.resizedBoundary?.blockId === this.block.id
				&& this.resizedBoundary.boundaryIndex === boundaryIndex;

			return isResized ? this.previewY : null;
		},
		// The mode is held outside the lane: the caption of the lane and a menu item switch the same one.
		laneEditService(laneId: string): PoolLaneTitleEditService
		{
			return poolLaneTitleEditServices.get(this.block.id, laneId);
		},
		isLaneEditing(laneId: string): boolean
		{
			return this.laneEditService(laneId).isEdit.value;
		},
		// The name of a lane is edited by a double click on it, so the ban cannot be left to the
		// context menu the lock already trims.
		onLaneEditRequest(laneId: string): void
		{
			if (!canEditPoolLanes() || !this.poolLanes.some((lane) => lane.id === laneId))
			{
				return;
			}

			this.laneEditService(laneId).startEdit();
		},
		async onLaneConfirm(laneId: string, title: string): Promise<void>
		{
			const index = this.poolLanes.findIndex((lane) => lane.id === laneId);
			if (index === -1)
			{
				return;
			}

			this.laneEditService(laneId).confirm();

			await this.renameLane(this.block, index, title);
		},
	},
	template: `
		<Groupable :block="block" :resolveMembers="resolvePoolMembers">
			<ResizableBlock
				class="editor-chart-block-pool__resizable"
				:block="block"
				v-bind="diagramA11y.nodeAttrs(block.id)"
				:minWidth="minWidth"
				:minHeight="minHeight"
				:resolveEdgeBounds="resolveEdgeBounds"
				:canStartMove="canStartPoolMove"
			>
				<template #default="{ isHighlighted, isResize, isDragged, isDisabled }">
					<BlockContainer
						class="editor-chart-block-pool"
						:block="block"
						:data-testid="$testId('bizprocdesigner-block-pool', block.id)"
						:highlighted="(isHighlighted || isResize) && !isDragged"
						:disabled="isDisabled"
						:backgroundColor="backgroundColor"
						:borderColor="borderColor"
						:contextMenuItems="contextMenuItems"
						@mouseup="blockMediator.handleMouseUp($event, block)"
						@mousedown="blockMediator.handleMouseDown($event)"
					>
						<BlockLayoutWidget
							:block="block"
							:moreMenuItems="contextMenuItems"
							:moreMenuAriaLabel="menuAriaLabel"
							:dragged="isDragged"
							:resized="isResize"
							:disabled="isDisabled"
						>
							<template #[blockLayoutSlotNames.TOP_MENU_TITLE]>
								<EditNodeTitle
									:block="block"
									:ariaLabel="titleAriaLabel"
								/>
							</template>

							<template #[blockLayoutSlotNames.TOP_MENU]>
								<DeleteBlockIconBtn
									:blockId="block.id"
									:disabled="isDisabled"
									:deleteHandler="deletePool"
									:aria-label="deleteAriaLabel"
								/>
								<IconDivider/>
							</template>

							<template #[blockLayoutSlotNames.DEFAULT]>
								<PoolLane
									v-for="(lane, index) in poolLanes"
									:key="lane.id"
									:ref="(component) => setLaneRef(lane.id, component)"
									:blockId="block.id"
									:lane="lane"
									:index="index"
									:menuItems="laneMenuItems[index]"
									:highlighted="lane.id === highlightedLaneId"
									:dropTarget="dropTargetLaneIds.has(lane.id)"
									:editing="isLaneEditing(lane.id)"
									:deletesPool="crossDeletesPool"
									:poolTitle="poolName"
									:reorderable="canReorderLanes"
									:selected="lane.id === activePoolLane.selectedLaneId.value"
									:scale="zoom"
									:class="{ '--first': index === 0, '--last': index === poolLanes.length - 1 }"
									:style="laneStyle(index)"
									@editRequest="onLaneEditRequest(lane.id)"
									@delete="onLaneDelete(lane.id)"
									@confirm="onLaneConfirm(lane.id, $event)"
									@cancel="laneEditService(lane.id).cancel()"
									@titlePress="startReorder($event, block, lane.id)"
								/>
								<div
									v-if="canResizeLanes"
									class="editor-chart-block-pool__lane-handles"
								>
									<PoolLaneResizeHandle
										v-for="boundary in laneBoundaries"
										:key="boundary.index"
										:pool="block"
										:boundaryIndex="boundary.index"
										:offsetTop="boundary.offsetTop"
										:previewY="boundaryPreviewY(boundary.index)"
									/>
									<div
										v-if="reorderLineTop !== null"
										class="editor-chart-block-pool__reorder-line"
										:style="{ top: reorderLineTop + 'px' }"
										aria-hidden="true"
										:data-testid="$testId('bizprocdesigner-pool-lane-reorder-line', block.id)"
									></div>
								</div>
							</template>

							<template #[blockLayoutSlotNames.STATUS]>
								<UpdatePublishedStatusLabel :block="block"/>
							</template>
						</BlockLayoutWidget>
					</BlockContainer>
				</template>
			</ResizableBlock>
		</Groupable>
	`,
};
