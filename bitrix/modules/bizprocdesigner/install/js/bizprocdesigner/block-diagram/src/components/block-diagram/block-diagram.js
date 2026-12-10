import './block-diagram.css';
import type { MenuItemOptions } from 'ui.vue3.components.menu';
import {
	onMounted,
	onUnmounted,
	useTemplateRef,
	computed,
	ref,
	toValue,
	watch,
	type ComputedRef,
	type Ref,
} from 'ui.vue3';
import { CanvasTransform } from '../canvas-transform/canvas-transform';
import { Connection } from '../connection/connection';
import { DeleteConnectionBtn } from '../delete-connection-btn/delete-connection-btn';
import { ContextMenuLayout } from '../context-menu-layout/context-menu-layout';
import { GroupedBlocks } from '../grouped-blocks/grouped-blocks';
import { GroupedConnections } from '../grouped-connections/grouped-connections';
import { ConnectionPreview } from '../connection-preview/connection-preview.ts';
import { MoveableBlock } from '../moveable-block/moveable-block';
import { BlockContentStub } from '../block-content-stub/block-content-stub';
import {
	useHistory,
	useBlockDiagram,
	useModelValue,
	useWatchProps,
	useRegisterHooks,
	useInitAppElements,
	useDragAndDrop,
	useContextMenu,
	useDisplacedBlocks,
	DISPLACED_STATE_DURATION_MS,
	useKeyboardPan,
	useLoc,
	useActionKeyshortcuts,
	useCanvasFocus,
	useCanvasEscapeFallback,
	pruneHiddenSelection,
	useActiveBlockSync,
} from '../../composables';
import {
	getGroupBlockSlotName,
	getGroupConnectionSlotName,
	isInputEventTarget,
	isValidMinZoom,
	CANVAS_ACTION_ID,
	buildCanvasKeyShortcuts,
	GRID_DEFAULT_SIZE,
} from '../../utils';

import {
	HOOK_NAMES,
	CURSOR_TYPES,
	CONNECTION_OFFSET,
	CONNECTION_BEND_OFFSET,
	CONNECTION_BORDER_RADIUS,
	BLOCK_INDEXES,
	ELEVATION_OFFSET_CSS_VARIABLE,
	DISPLACED_DURATION_CSS_VARIABLE,
} from '../../constants';
import type {
	BlockGroupNames,
	ConnectionGroupNames,
	DiagramBlock,
	DiagramBlockId,
	DiagramConnection,
	NavigableBlockFilter,
	NavigationOrder,
} from '../../types';

type BlockDiagramSetup = {
	blockGroupNames: BlockGroupNames;
	connectionGroupNames: ConnectionGroupNames;
	getGroupBlockSlotName: typeof getGroupBlockSlotName;
	getGroupConnectionSlotName: typeof getGroupConnectionSlotName;
	openContextMenu: (event: MouseEvent) => void;
	canvasLabel: string;
	onCanvasMouseDown: (event: MouseEvent) => void;
	onHandModeExitRequest: () => void;
	keyShortcuts: ComputedRef<string>;
	activeElementId: Ref<string | null>;
};

// Everything that can hold the focus of its own inside the canvas. A disabled control is left out:
// the browser gives it no focus either, so a press on one belongs to the canvas.
const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[contenteditable]:not([contenteditable="false"])',
	'[tabindex]',
].join(',');

const UI_CANVAS_GRID_COLOR = '#A1B8D9';
const UI_CANVAS_BACKGROUND_COLOR = '#ECF0F2';

// Built once: the canvas root carries it through every render of the diagram, and it says the same
// thing on each of them.
const CANVAS_ROOT_STYLE = Object.freeze({
	[ELEVATION_OFFSET_CSS_VARIABLE]: `${BLOCK_INDEXES.ELEVATION_OFFSET}`,
	[DISPLACED_DURATION_CSS_VARIABLE]: `${DISPLACED_STATE_DURATION_MS}ms`,
});

const BLOCK_DIAGRAM_CLASS_NAMES = {
	base: 'ui-block-diagram',
	ewResize: '--cursor-ew-resize',
	nsResize: '--cursor-ns-resize',
	nwSeResize: '--cursor-nwse-resize',
	neSwResize: '--cursor-nesw-resize',
	grabbing: '--grabbing',
	disabled: '--disabled',
};

type Props = {
	blocks: Array<DiagramBlock>,
	connections: Array<DiagramConnection>,
	canvasStyle: Object,
	snapToGrid: boolean,
	snapSize: number | null,
	zoomSensitivity: number,
	zoomSensitivityMouse: number,
	zoom: number,
	minZoom: number,
	maxZoom: number,
	historyHooks: Array<string>,
	snapshotHandler: () => void,
	revertHandler: () => void,
	disabled: boolean,
	handMode: boolean,
	connectionRouteHitTestEnabled: boolean,
	liftsDraggedNodes: boolean,
	contextMenuItems: Array<MenuItemOptions>,
	hiddenBlocks: Map<DiagramBlockId, DiagramBlockId>,
	blockLayers: Map<DiagramBlockId, number>,
	navigableBlockFilter: NavigableBlockFilter | null,
	navigationOrder: NavigationOrder | null,
	additionalAriaKeyshortcuts: Array<string>,
};

// @vue/component
export const BlockDiagram = {
	name: 'block-diagram',
	components: {
		CanvasTransform,
		ContextMenuLayout,
		GroupedBlocks,
		GroupedConnections,
		ConnectionPreview,
		Connection,
		DeleteConnectionBtn,
		MoveableBlock,
		BlockContentStub,
	},
	props: {
		additionalAriaKeyshortcuts: {
			type: Array,
			default: () => [],
		},
		/** @type Array<DiagramBlock> */
		blocks: {
			type: Array,
			required: true,
		},
		/** @type Array<DiagramConnection> */
		connections: {
			type: Array,
			required: true,
		},
		canvasStyle: {
			type: Object,
			default: () => ({
				style: 'grid',
				size: GRID_DEFAULT_SIZE,
				gridColor: UI_CANVAS_GRID_COLOR,
				backgroundColor: UI_CANVAS_BACKGROUND_COLOR,
			}),
		},
		// Allows snapping rather than turns it on: a gesture is aligned to the grid only while
		// Shift is held, and with the prop off Shift changes nothing.
		snapToGrid: {
			type: Boolean,
			default: false,
		},
		snapSize: {
			type: Number,
			default: null,
		},
		zoomSensitivity: {
			type: Number,
			default: 0.01,
		},
		zoomSensitivityMouse: {
			type: Number,
			default: 0.04,
		},
		zoom: {
			type: Number,
			default: 1,
		},
		minZoom: {
			type: Number,
			default: 0.2,
			validator(value): boolean
			{
				return isValidMinZoom(value);
			},
		},
		maxZoom: {
			type: Number,
			default: 4,
		},
		connectionOffset: {
			type: Number,
			default: CONNECTION_OFFSET,
		},
		connectionBendOffset: {
			type: Number,
			default: CONNECTION_BEND_OFFSET,
		},
		connectionBorderRadius: {
			type: Number,
			default: CONNECTION_BORDER_RADIUS,
		},
		historyHooks: {
			type: Array,
			default: () => ([
				HOOK_NAMES.END_DRAG_BLOCK,
				HOOK_NAMES.END_GESTURE,
				HOOK_NAMES.ADD_BLOCK,
				HOOK_NAMES.DELETE_BLOCK,
				HOOK_NAMES.CREATE_CONNECTION,
				HOOK_NAMES.DELETE_CONNECTION,
			]),
		},
		snapshotHandler: {
			type: Function,
			default: null,
		},
		revertHandler: {
			type: Function,
			default: null,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		// The hand mode is owned by the consumer: while it is on, the left button only moves the view.
		// The canvas never turns it on and asks to turn it off by `update:handMode(false)` on Escape.
		handMode: {
			type: Boolean,
			default: false,
		},
		connectionRouteHitTestEnabled: {
			type: Boolean,
			default: false,
		},
		// A drag of nodes lifts them over the backdrops a consumer raised above the nodes
		// (BLOCK_RESTING_BANDS.OVERLAY) until the release. Off, a dragged node keeps its usual step.
		liftsDraggedNodes: {
			type: Boolean,
			default: false,
		},
		enableGrouping: {
			type: Boolean,
			default: false,
		},
		/** @type Array<MenuItemOptions> */
		contextMenuItems: {
			type: Array,
			default: () => ([]),
		},
		// Blocks a container stands in for: hidden id → proxy id. A hidden block stays in the model,
		// the index and the history, but is not mounted, and its connections lead to the proxy.
		/** @type Map<DiagramBlockId, DiagramBlockId> */
		hiddenBlocks: {
			type: Map,
			default: () => new Map(),
		},
		// Layer slots of the nodes standing in containers: block id → slot (BLOCK_LAYER_SLOT). A node
		// with a slot rests in it, under the common layer; a node the map leaves out stays in the
		// common layer, so an empty map is the canvas as it is without layers.
		/** @type Map<DiagramBlockId, number> */
		blockLayers: {
			type: Map,
			default: () => new Map(),
		},
		// Which blocks are nodes of the keyboard traversal; without it every block of the model is.
		/** @type NavigableBlockFilter | null */
		navigableBlockFilter: {
			type: Function,
			default: null,
		},
		// The order of the traversal by the consumer; without it the canvas goes by the geometry.
		/** @type NavigationOrder | null */
		navigationOrder: {
			type: Function,
			default: null,
		},
	},
	emits: [
		'update:blocks',
		'update:connections',
		'update:handMode',
		HOOK_NAMES.CHANGED_BLOCKS,
		HOOK_NAMES.CHANGED_CONNECTIONS,
		HOOK_NAMES.START_DRAG_BLOCK,
		HOOK_NAMES.MOVE_DRAG_BLOCK,
		HOOK_NAMES.END_DRAG_BLOCK,
		HOOK_NAMES.END_GESTURE,
		HOOK_NAMES.ADD_BLOCK,
		HOOK_NAMES.ADD_BLOCKS,
		HOOK_NAMES.UPDATE_BLOCK,
		HOOK_NAMES.DELETE_BLOCK,
		HOOK_NAMES.CREATE_CONNECTION,
		HOOK_NAMES.ADD_CONNECTIONS,
		HOOK_NAMES.DELETE_CONNECTION,
		HOOK_NAMES.BLOCK_TRANSITION_START,
		HOOK_NAMES.BLOCK_TRANSITION_END,
		HOOK_NAMES.CONNECTION_TRANSITION_START,
		HOOK_NAMES.CONNECTION_TRANSITION_END,
		HOOK_NAMES.DROP_NEW_BLOCK,
	],
	// eslint-disable-next-line max-lines-per-function
	setup(props: Props, { emit }): BlockDiagramSetup
	{
		const {
			connectionGroupNames,
			groupedConnections,
			cursorType,
			blockIntersections,
			isRunUpdateBlocksCommand,
			blockElMap,
			purgeBlockGeometry,
			purgeBlockGeometryExcept,
			isRenderOptimizationAvailable,
			connectionPreview,
			clearConnectionPreview,
			inputState,
			hiddenBlocks,
			isBlockHidden,
			releaseHiddenBlocks,
			blockIdsInModel,
			highlitedBlockIds,
			activeElementId,
		} = useBlockDiagram(props);
		const fitToViewKeyshortcuts = useActionKeyshortcuts(CANVAS_ACTION_ID.FIT_TO_VIEW);
		const keyShortcuts = computed((): string => {
			return buildCanvasKeyShortcuts(toValue(fitToViewKeyshortcuts), {
				withActiveBlockKeys: true,
				additionalAriaKeyshortcuts: props.additionalAriaKeyshortcuts,
			});
		});

		const blockDiagramRef = useTemplateRef('blockDiagram');
		const canvasTransformRef = useTemplateRef('canvasTransform');
		const initAppElements = useInitAppElements({ blockDiagramRef });
		const { focusCanvas } = useCanvasFocus();
		const loc = useLoc();
		const canvasLabel = loc.getMessage('UI_BLOCK_DIAGRAM_CANVAS_LABEL');

		const { makeSnapshot } = useHistory();
		const { dispose: disposeModelValue } = useModelValue(emit);
		const { dispose: disposeWatchProps } = useWatchProps(props);
		useActiveBlockSync();
		const { dispose: disposeRegisterHooks } = useRegisterHooks(
			{
				...Object.entries(HOOK_NAMES)
					.reduce((acc, [name, hookName]) => {
						acc[hookName] = (...args) => {
							emit(hookName, ...args);
						};

						return acc;
					}, {}),
			},
			{
				[HOOK_NAMES.ADD_BLOCK](block)
				{
					isRunUpdateBlocksCommand.value = true;
					blockIntersections.insertBlock(block);
				},
				[HOOK_NAMES.ADD_BLOCKS](blocks)
				{
					isRunUpdateBlocksCommand.value = true;
					toValue(blocks)
						.forEach((block) => {
							blockIntersections.insertBlock(block);
						});
				},
				[HOOK_NAMES.UPDATE_BLOCK](oldBlock, newBlock)
				{
					isRunUpdateBlocksCommand.value = true;
					blockIntersections.updateBlock(oldBlock, newBlock);

					// Geometry retention/purge only exists under render optimization; under N
					// nothing is retained (unmount clears rects) — strict no-op. Under Y a
					// culled node moved programmatically keeps stale retained coordinates with
					// no remount to refresh them: invalidate so the next mount re-measures.
					if (toValue(isRenderOptimizationAvailable) && !toValue(blockElMap).has(toValue(newBlock).id))
					{
						purgeBlockGeometry(toValue(newBlock).id);
					}
				},
				[HOOK_NAMES.DELETE_BLOCK](block)
				{
					isRunUpdateBlocksCommand.value = true;
					blockIntersections.removeBlock(toValue(block));
					// Under Y, deleting an already-culled node has no unmount to clear its
					// retained rect, so purge explicitly. Under N unmount clears it → no-op.
					// A hidden node keeps its geometry under N too and has no unmount either.
					if (toValue(isRenderOptimizationAvailable) || isBlockHidden(toValue(block).id))
					{
						purgeBlockGeometry(toValue(block).id);
					}
				},
				[HOOK_NAMES.DELETE_BLOCKS](blocks)
				{
					isRunUpdateBlocksCommand.value = true;
					const renderOptimization = toValue(isRenderOptimizationAvailable);
					toValue(blocks)
						.forEach((block) => {
							blockIntersections.removeBlock(toValue(block));
							if (renderOptimization || isBlockHidden(toValue(block).id))
							{
								purgeBlockGeometry(toValue(block).id);
							}
						});
				},
				// Unlike the block hooks above, this one fires AFTER the props watcher of the same
				// change: the revert emits update:blocks first and the watcher flushes before
				// useHistory() gets here. So isRunUpdateBlocksCommand must NOT be raised because the run
				// it would suppress is already over, nothing would clear it, and it would suppress
				// the index rebuild of the next, unrelated change instead.
				[HOOK_NAMES.HISTORY_NEXT]({ snapshot })
				{
					// The block index is left to that watcher pass: it clears and reloads the very
					// model this snapshot restores, so rebuilding it here would build the whole
					// index a second time on every history step.
					//
					// The connection index still needs an immediate rebuild: the watcher's clear()
					// empties it and its own loadConnections only lands on the next frame, so a
					// restored connection would render culled for that frame. The synchronous
					// rebuild supersedes that pending frame.
					blockIntersections.loadConnectionsFromSnapshot(toValue(snapshot.connections), toValue(snapshot.blocks));
					// Purge retained geometry of culled nodes dropped by the restore (no
					// unmount to clear them). Under N nothing is retained → no-op.
					if (toValue(isRenderOptimizationAvailable))
					{
						purgeBlockGeometryExcept(toValue(snapshot.blocks).map((block) => block.id));
					}
				},
				// Same ordering as HISTORY_NEXT: the flag would outlive its own change.
				[HOOK_NAMES.HISTORY_PREV]({ snapshot })
				{
					// Same split as HISTORY_NEXT: the block index comes from the props watcher.
					blockIntersections.loadConnectionsFromSnapshot(toValue(snapshot.connections), toValue(snapshot.blocks));
					if (toValue(isRenderOptimizationAvailable))
					{
						purgeBlockGeometryExcept(toValue(snapshot.blocks).map((block) => block.id));
					}
				},
			},
			{
				...props.historyHooks.reduce((acc, hookName) => {
					acc[hookName] = () => makeSnapshot();

					return acc;
				}, {}),
			},
		);
		// Copied, so a map the consumer mutates in place is read as a whole new answer. A block that
		// left the map unmounted and outside the model has no unmount to drop its kept geometry.
		watch(() => props.hiddenBlocks, (newHiddenBlocks: Map<DiagramBlockId, DiagramBlockId>) => {
			const previousIds = [...toValue(hiddenBlocks).keys()];
			hiddenBlocks.value = new Map(newHiddenBlocks instanceof Map ? newHiddenBlocks : []);

			const modelIds = toValue(blockIdsInModel);
			previousIds.forEach((blockId) => {
				if (!isBlockHidden(blockId) && !modelIds.has(blockId))
				{
					purgeBlockGeometry(blockId);
				}
			});

			pruneHiddenSelection(highlitedBlockIds, isBlockHidden);
			releaseHiddenBlocks();
			blockIntersections.selectVisibleBlocks();
			blockIntersections.loadConnections();
		}, { immediate: true, deep: true });

		const { onDrop } = useDragAndDrop();
		const { clear: clearDisplacedBlocks } = useDisplacedBlocks();
		const isGrabbing = ref(false);

		const blockDiagramClassNames = computed(() => ({
			[BLOCK_DIAGRAM_CLASS_NAMES.base]: true,
			[BLOCK_DIAGRAM_CLASS_NAMES.grabbing]: isGrabbing.value,
			[BLOCK_DIAGRAM_CLASS_NAMES.disabled]: props.disabled,
			[BLOCK_DIAGRAM_CLASS_NAMES.ewResize]: toValue(cursorType) === CURSOR_TYPES.EW_RESIZE,
			[BLOCK_DIAGRAM_CLASS_NAMES.nsResize]: toValue(cursorType) === CURSOR_TYPES.NS_RESIZE,
			[BLOCK_DIAGRAM_CLASS_NAMES.nwSeResize]: toValue(cursorType) === CURSOR_TYPES.NWSE_RESIZE,
			[BLOCK_DIAGRAM_CLASS_NAMES.neSwResize]: toValue(cursorType) === CURSOR_TYPES.NESW_RESIZE,
		}));

		const { showMenu } = useContextMenu();

		useKeyboardPan();
		useCanvasEscapeFallback();

		onMounted(() => {
			initAppElements.onMountedAppElements();
			inputState.attach();
		});

		onUnmounted(() => {
			clearConnectionPreview(toValue(connectionPreview)?.activationKey);
			disposeModelValue();
			disposeWatchProps();
			disposeRegisterHooks();
			blockIntersections.clear();
			// The flash of a corrected position expires on a timer of its own, and a canvas taken off
			// the page leaves it running: it would fire into a state nothing reads any more.
			clearDisplacedBlocks();
			initAppElements.onUnmountedAppElements();
			inputState.detach();
		});

		// The canvas takes native drag-and-drop from the outside - a catalog item is dropped onto
		// it - but never starts one of its own. A press on a port or a node opens a canvas gesture
		// and keeps the event to itself, so nothing is left to cancel the browser's own drag: it
		// starts alongside the gesture and drags a ghost that lands nowhere. An editable region
		// inside a node is not canvas - text there stays draggable.
		function onDragStart(event: DragEvent): void
		{
			if (isInputEventTarget(event))
			{
				return;
			}

			event.preventDefault();
		}

		function onDragEnter(event)
		{
			isGrabbing.value = true;
		}

		function onDragLeave(event)
		{
			isGrabbing.value = false;
		}

		function onDragDrop(event): void
		{
			isGrabbing.value = false;
			onDrop(event);
		}

		function onHandModeExitRequest(): void
		{
			emit('update:handMode', false);
		}

		// Arrows belong to the canvas only while the focus stands inside it, so a click has to hand the
		// focus over - otherwise panning would be reachable by Tab alone. A press that lands on
		// something able to take the focus itself - a field, or a link or a button a consumer put
		// inside a node - is left to that element: taking the focus here would blink through the
		// canvas, and in WebKit, which focuses no button on click, the canvas would simply keep it.
		function onCanvasMouseDown(event: MouseEvent): void
		{
			// The root itself matches the selector by its own tabindex, and it is the element the focus
			// is being handed to.
			const focusable = event.target?.closest?.(FOCUSABLE_SELECTOR) ?? null;

			if (focusable !== null && focusable !== toValue(blockDiagramRef))
			{
				return;
			}

			focusCanvas();
		}

		function openContextMenu(event: MouseEvent): void
		{
			// The hand mode answers no click of the canvas, the right one included.
			if (toValue(canvasTransformRef)?.isHandInert === true)
			{
				return;
			}

			if (props.contextMenuItems.length > 0)
			{
				showMenu(
					{ clientX: event.clientX, clientY: event.clientY },
					{ items: props.contextMenuItems },
				);
			}
		}

		return {
			blockDiagramClassNames,
			canvasRootStyle: CANVAS_ROOT_STYLE,
			visibleBlockGroupNames: blockIntersections.visibleBlockGroupNames,
			groupedConnections,
			connectionGroupNames,
			getGroupBlockSlotName,
			getGroupConnectionSlotName,
			onDragDrop,
			onDragEnter,
			onDragLeave,
			onDragStart,
			openContextMenu,
			onHandModeExitRequest,
			canvasLabel,
			onCanvasMouseDown,
			keyShortcuts,
			activeElementId,
		};
	},
	template: `
		<div
			:class="blockDiagramClassNames"
			:style="canvasRootStyle"
			:data-testid="$blockDiagramTestId('blockDiagram')"
			ref="blockDiagram"
			role="group"
			:tabindex="disabled ? -1 : 0"
			:aria-label="canvasLabel"
			:aria-keyshortcuts="keyShortcuts"
			:aria-activedescendant="activeElementId ?? null"
			@mousedown="onCanvasMouseDown"
			@dragstart="onDragStart"
			@dragover.prevent
			@dragenter="onDragEnter"
			@dragleave="onDragLeave"
			@drop="onDragDrop"
		>
			<CanvasTransform
				ref="canvasTransform"
				:canvasStyle="canvasStyle"
				:zoomSensitivity="zoomSensitivity"
				:zoomSensitivityMouse="zoomSensitivityMouse"
				:selectionEnabled="enableGrouping"
				@contextmenu.prevent="openContextMenu"
				@requestHandModeExit="onHandModeExitRequest"
			>
				<slot name="group-selection-box"/>
				<ContextMenuLayout>
					<GroupedConnections>
						<template
							v-for="groupName in connectionGroupNames"
							#[getGroupConnectionSlotName(groupName)]="{ connections }"
							:key="groupName"
						>
							<slot
								v-for="connection in connections"
								:name="getGroupConnectionSlotName(groupName)"
								:key="connection.id"
								:connection="connection"
							>
								<Connection
									:connection="connection"
									:key="connection.id"
								>
									<template #default="{ isDisabled }">
										<DeleteConnectionBtn
											:connectionId="connection.id"
											:disabled="isDisabled"
										/>
									</template>
								</Connection>
							</slot>
						</template>

						<template #new-connection>
							<slot name="new-connection"/>
						</template>
					</GroupedConnections>
					<ConnectionPreview/>
					<GroupedBlocks>
						<template
							v-for="groupName in visibleBlockGroupNames"
							#[getGroupBlockSlotName(groupName)]="{ blocks }"
							:key="groupName"
						>
							<slot
								v-for="block in blocks"
								:name="getGroupBlockSlotName(groupName)"
								:key="block.id"
								:block="block"
							>
								<MoveableBlock
									:block="block"
									:key="block.id"
								>
									<template #default="{ isHighlighted, isDragged, isDisabled }">
										<BlockContentStub
											:block="block"
											:highlighted="isHighlighted"
											:dragged="isDragged"
											:disabled="isDisabled"
										/>
									</template>
								</MoveableBlock>
							</slot>
						</template>
					</GroupedBlocks>
				</ContextMenuLayout>
			</CanvasTransform>
		</div>
	`,
};
