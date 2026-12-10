import { Text, Type, Loc, Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { type MenuItemOptions } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { UI } from 'ui.notification';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import {
	useHistory,
	GroupSelectionBox,
	useKeyboardShortcuts,
	useBlockDiagram,
	useCanvas,
	useCopyPaste,
	useHighlightedBlocks,
	useContextMenu,
	useSelectionContainer,
	formatComboCaption,
	SELECTION_CONTAINER_STATUS,
	type CopyPasteMenuItem,
	type DiagramPasteBlocksPayload,
} from 'bizprocdesigner.block-diagram';
import {
	computed,
	toValue,
	watch,
	nextTick,
	onMounted,
	onUnmounted,
	onBeforeUnmount,
	reactive,
	provide,
	useTemplateRef,
	ref,
} from 'ui.vue3';
import { storeToRefs } from 'ui.vue3.pinia';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode, type FeatureCodeType } from 'bizprocdesigner.feature';

import {
	BlockDiagram as BlockDiagramEntity,
	diagramStore as useDiagramStore,
	BLOCK_SLOT_NAMES,
	buildHiddenBlocks,
	CONNECTION_SLOT_NAMES,
	rewriteActivityIds,
	getConnectedPortIds,
	getUnconfiguredConnectedAuxPortIds,
	shouldRemoveOrphanedAuxPort,
	syncPortsWithActionAuxPorts,
	getFrameMinSize,
	blocksToModel,
	blocksToView,
	canvasViewOffsetY,
	withoutMissingCollapsedMembers,
	withCollapsedMembersIncluded,
	withCollapsedMembersRemapped,
} from '../../../../entities/blocks';
import {
	injectFrameOwnership,
	provideFrameOwnership,
} from '../../../../entities/blocks/composables/use-frame-ownership';
import { buildFrameBlockFromRect, findFrameCatalogCard, useCatalogStore } from '../../../../entities/catalog';
import { EDITOR_ACTION_ID } from '../../../../entities/hotkeys';
import {
	isDiagramNavigationNode,
	processBranches,
	useDiagramA11yStore,
	useNavigationAnnouncements,
} from '../../../../features/diagram-a11y';
import { reportInsertOutcome, useSaveToLibrary } from '../../../../features/fragment-library';
import {
	READABLE_EXPRESSION_SHOW_SOURCE_EVENT,
} from '../../../../features/node-settings/ui/readable-expression-popover/readable-expression-popover';
import {
	createInputBaseSettingsInActivity,
} from '../../../../features/node-settings/lib/create-input-base-settings.ts';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { ScopePins, useCollapseSelection } from '../../../../features/template-blocks/index.ts';
import {
	registerPoolLaneLayoutPublication,
	useActivePoolLane,
	useLaneMembership,
} from '../../../../features/pool-lanes';
import { getActionAuxPortsFromActivity } from '../../../../entities/node-settings/utils/action-aux-ports';
import { useFeature, useFrameCollapseFeature, useLoc } from '../../../../shared/composables';
import { getSetupClipboardConstants } from '../../lib/setup-clipboard-constants.ts';
import { persistNodeClipboard } from '../../../../shared/composables/persistent-node-clipboard';
import {
	PORT_TYPES,
	BLOCK_TYPES,
	BLOCK_TYPES_WITHOUT_SETTINGS,
	FRAGMENT_LIBRARY_EVENTS,
	NODE_CARD_DUPLICATE_TEXT_HIDDEN,
	isBackdropBlockType,
} from '../../../../shared/constants';
import { type Block, type BlockPosition, type Connection, type Port } from '../../../../shared/types';
import { useToastStore } from '../../../../shared/stores';
import { createUniqueId } from '../../../../shared/utils';
import { trackFocusThroughDeletion } from '../../../../shared/utils/focus-rescue';
import { useActiveNodeActions } from '../../lib/use-active-node-actions';
import { setOutputsSelected } from '../../../../shared/utils/output-visibility.ts';
import {
	useAddCatalogNode,
	useGraphSwapRedraw,
	useInsertFragment,
	useInsertNodeIntoConnection,
	BlockMediator,
	askPoolDeleteConsent,
	getContextMenuItemHtml,
	planPoolDelete,
} from '../../lib';

import './block-diagram.css';

type SetupType = {
	blocks: Array<Block>,
	connections: Array<Connection>,
	blockSlotNames: { [string]: string },
	connectionSlotNames: { [string]: string },
	onDropNewBlock: (block: Block) => void,
	highlitedBlockIds: Array<string>,
	isFeatureAvailable: (featureCode: FeatureCodeType) => boolean,
	pasteMenuItem: MenuItemOptions,
	isWriteLocked: boolean,
	isNavigableBlock: (block: Block) => boolean,
	onRootContextMenu: (event: MouseEvent) => void,
	onRootPointerDown: () => void,
	onRootKeyDown: (event: KeyboardEvent) => void,
	onRootFocus: (event: FocusEvent) => void,
	navigationOrderWithAnnouncements: (direction: string, id: ?string) => ?string,
	pointerModality: Object,
	nodeKeyShortcuts: Object,
};

const DEFAULT_SELECTION_PADDING = { top: 27, bottom: 25, left: 17, right: 17 };
const DEFAULT_BLOCK_SIZE = { width: 150, height: 100 };
const SWITCHER_WIDTH = 17;
const AUTOSAVE_DELAY = 700;
const CONNECTION_PREVIEW_SELECTOR = '.ui-block-diagram-connection-preview';
const CONNECTION_PREVIEW_PATH_SELECTOR = '.ui-block-diagram-connection-preview__path';
const CONNECTION_PREVIEW_MARKER_SELECTOR = '.ui-block-diagram-connection-preview__marker';

// mousedown on these elements must not close the settings panel (connection line / its delete button)
const CONNECTION_ELEMENT_SELECTOR = '.ui-block-diagram-connection, .ui-block-diagram-delete-connection-btn';
// The root of the canvas takes the focus back when a refused window has nothing else to return it to.
const CANVAS_ROOT_SELECTOR = '.ui-block-diagram';

const COPY_GROUP_TEST_ID = 'bizprocdesigner-group-menu-copy';
const DELETE_GROUP_TEST_ID = 'bizprocdesigner-group-menu-delete';
const PASTE_TEST_ID = 'bizprocdesigner-canvas-menu-paste';
const SAVE_TO_LIBRARY_TEST_ID = 'bizprocdesigner-group-menu-save-to-library';
const CREATE_FRAME_TEST_ID = 'bizprocdesigner-group-menu-create-frame';
const CREATE_FRAME_OCCUPIED_NOTIFICATION_DELAY = 5000;
const INSERT_FROM_LIBRARY_TEST_ID = 'bizprocdesigner-canvas-menu-insert-from-library';
const INSERT_FROM_LIBRARY_ITEM_ID = 'insert-from-library';
const INSERT_CONTAINER_OCCUPIED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_INSERT_CONTAINER_OCCUPIED';
const INSERT_CONTAINER_OCCUPIED_TAG = 'fragment-insert-container-occupied';

type AutosaveScheduler = {
	schedule: () => void,
	cancel: () => void,
	flush: () => void,
};

export function applyOutputSelectionIntent(store, history, scheduler, intent): boolean
{
	if ((intent.isContextCurrent && !intent.isContextCurrent())
		|| (intent.definitionId !== undefined
			&& intent.definitionId !== (store.templateBlockScope?.definitionId ?? null)))
	{
		return false;
	}
	const block = store.scopeBlocks.find((item) => item.id === intent.blockId);
	if (!block || store.isWriteLocked || !Array.isArray(intent.keys) || !Type.isBoolean(intent.selected))
	{
		return false;
	}

	const next = setOutputsSelected(block.node?.outputVisibility, intent.keys, intent.selected);
	if (!store.setBlockOutputVisibility(block.id, next))
	{
		return false;
	}

	history.makeSnapshot();
	scheduler.schedule();

	return true;
}

export function probeRenderedConnectionPreview(
	container: Element,
	activationKey: string,
	currentActivationKey: ?string,
): boolean
{
	if (currentActivationKey !== activationKey || !Type.isElementNode(container))
	{
		return false;
	}

	const previews = container.querySelectorAll(CONNECTION_PREVIEW_SELECTOR);
	if (previews.length !== 1)
	{
		return false;
	}

	const paths = previews[0].querySelectorAll(CONNECTION_PREVIEW_PATH_SELECTOR);
	const markers = previews[0].querySelectorAll(CONNECTION_PREVIEW_MARKER_SELECTOR);
	if (paths.length !== 2 || markers.length !== 2)
	{
		return false;
	}

	const hasValidPaths = [...paths].every((path) => {
		const value = path.getAttribute('d');

		return Type.isStringFilled(value)
			&& value.trim() !== ''
			&& !/NaN|Infinity/.test(value)
		;
	});
	const hasValidMarkers = [...markers].every((marker) => {
		return ['cx', 'cy'].every((attribute) => {
			const value = marker.getAttribute(attribute);

			return Type.isStringFilled(value)
				&& value.trim() !== ''
				&& Number.isFinite(Number(value))
			;
		});
	});

	return hasValidPaths && hasValidMarkers;
}

function isSameHiddenBlocks(first: Map<string, string>, second: Map<string, string>): boolean
{
	if (first.size !== second.size)
	{
		return false;
	}

	for (const [blockId, proxyId] of first)
	{
		if (second.get(blockId) !== proxyId)
		{
			return false;
		}
	}

	return true;
}

// The slots of the visible blocks: a hidden block is not on the canvas.
function syncBlockLayers(
	layers: Map<string, number>,
	slotOf: Map<string, number>,
	hiddenBlocks: Map<string, string>,
): void
{
	for (const blockId of layers.keys())
	{
		if (!slotOf.has(blockId) || hiddenBlocks.has(blockId))
		{
			layers.delete(blockId);
		}
	}

	slotOf.forEach((slot: number, blockId: string) => {
		if (!hiddenBlocks.has(blockId) && layers.get(blockId) !== slot)
		{
			layers.set(blockId, slot);
		}
	});
}

export function createAutosaveScheduler(
	autosave: () => mixed,
	delay: number = AUTOSAVE_DELAY,
): AutosaveScheduler
{
	let timerId = null;

	function cancel(): void
	{
		if (timerId === null)
		{
			return;
		}

		clearTimeout(timerId);
		timerId = null;
	}

	function schedule(): void
	{
		cancel();
		timerId = setTimeout(() => {
			timerId = null;
			void autosave();
		}, delay);
	}

	// Sends the change waiting out the delay right now: the person is about to give the template back,
	// and a save left to the timer would fire when there is nothing left to write with.
	function flush(): void
	{
		if (timerId === null)
		{
			return;
		}

		cancel();
		void autosave();
	}

	return { schedule, cancel, flush };
}

/**
 * The selection on its way into the library: the very blocks that are highlighted and only the links
 * with both ends among them. A link leading out of the selection is left out exactly as copying leaves
 * it out - saved, it would point at a node the fragment does not carry (INV-07).
 *
 * A collapsed plate carries the blocks it hides, as copying does, and its list names only the blocks of
 * the fragment: inserted back, a list naming the source blocks would hide them.
 */
export function selectFragmentForLibrary(
	blocks: Array<Block>,
	connections: Array<Connection>,
	selectedIds: Array<string>,
): ?{ blocks: Array<Block>, connections: Array<Connection> }
{
	const selected = new Set(withCollapsedMembersIncluded(blocks, selectedIds));
	const usage = blocks.find((block) => selected.has(block.id)
		&& block.activity?.Type === 'NodeSubWorkflowActivity');
	if (usage)
	{
		UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_LIBRARY_REFUSED', {
				'#TITLE#': usage.activity.Properties?.Title ?? '',
			}) ?? ''),
		});

		return null;
	}

	return {
		blocks: withCollapsedMembersRemapped(blocks.filter((block) => selected.has(block.id)), new Map()),
		connections: connections.filter(
			(connection) => selected.has(connection.sourceBlockId) && selected.has(connection.targetBlockId),
		),
	};
}

// The canvas owns the phrase and the hotkey caption of its own action; the markup, the item id and
// the test id stay the editor's own.
function toEditorMenuItem(id: string, testId: string, item: CopyPasteMenuItem): MenuItemOptions
{
	return {
		id,
		disabled: item.disabled,
		html: getContextMenuItemHtml(item.text, item.hotkey),
		// Lower-case key on purpose: dataset.testid renders as data-testid, the attribute
		// page.getByTestId() looks for.
		dataset: { testid: testId },
		onclick: item.onclick,
	};
}

// @vue/component
export const BlockDiagram = {
	name: 'BlockDiagramWidget',
	components: {
		BlockDiagramEntity,
		GroupSelectionBox,
		ScopePins,
		UiButton,
	},
	props: {
		disabled: {
			type: Boolean,
			default: false,
		},
		enableGrouping: {
			type: Boolean,
			default: false,
		},
		// Owned by the application: the canvas asks to leave the mode by `update:handMode(false)`.
		handMode: {
			type: Boolean,
			default: false,
		},
		notesMode: {
			type: Boolean,
			default: false,
		},
		navigationOrder: {
			type: Function,
			default: null,
		},
		currentConnectionId: {
			type: String,
			default: null,
		},
		activeIdentityKey: {
			type: Function,
			default: null,
		},
	},
	emits: ['update:handMode'],
	// eslint-disable-next-line max-lines-per-function
	setup(props): SetupType
	{
		provide(NODE_CARD_DUPLICATE_TEXT_HIDDEN, true);
		const diagramStore = useDiagramStore();
		const {
			scopeBlocks: blocksInStore,
			scopeConnections: connectionsInStore,
		} = storeToRefs(diagramStore);
		const { getMessage } = useLoc();
		const highlightedBlocks = useHighlightedBlocks();
		const highlitedBlockIds = highlightedBlocks.highlitedBlockIds;
		const { isFeatureAvailable } = useFeature();
		const blockDiagram = useBlockDiagram();
		const nodeKeyShortcuts = computed(() => {
			const active = (toValue(blockDiagram.blocks) ?? []).find((block) => {
				return block.id === toValue(blockDiagram.activeBlockId);
			});
			if (!active || props.disabled)
			{
				return [];
			}

			const shortcuts = ['Shift+F10'];
			const isEditable = !diagramStore.isWriteLocked && !props.notesMode;
			if (isEditable && [BLOCK_TYPES.FRAME, BLOCK_TYPES.POOL, BLOCK_TYPES.COMMENT].includes(active.type))
			{
				shortcuts.push('Enter');
			}

			return shortcuts;
		});
		const activeNodeActions = useActiveNodeActions({
			root: blockDiagram.blockDiagramRef,
			isNotesMode: computed(() => props.notesMode),
			disabled: computed(() => props.disabled),
		});
		const pointerModality = ref(false);

		function onRootPointerDown(): void
		{
			pointerModality.value = true;
			activeNodeActions.onRootPointerDown();
		}

		function onRootKeyDown(event: KeyboardEvent): void
		{
			if (event.target === toValue(blockDiagram.blockDiagramRef))
			{
				pointerModality.value = false;
			}

			onCanvasKeyDown(event);
		}

		function onRootFocus(event: FocusEvent): void
		{
			activeNodeActions.onRootFocus(event);

			if (event.target === toValue(blockDiagram.blockDiagramRef)
				&& event.target.matches(':focus-visible'))
			{
				pointerModality.value = false;
			}
		}
		const { copyPasteBuffer } = blockDiagram;
		onUnmounted(persistNodeClipboard(
			copyPasteBuffer,
			Loc.getMessage('USER_ID'),
			window,
			(content) => ({
				...content,
				templateConstants: getSetupClipboardConstants(
					content.blocks,
					diagramStore.template.CONSTANTS,
					(block) => diagramStore.getSetupConstantIdsFromBlock(block),
				),
			}),
		));
		const poolLaneLayoutPublication = registerPoolLaneLayoutPublication(diagramStore, blockDiagram);
		const { connectionPreview, hooks } = blockDiagram;
		const blockDiagramEntityRef = useTemplateRef('blockDiagramEntity');
		function probeConnectionPreview(activationKey: string): boolean
		{
			const container = blockDiagramEntityRef.value?.$el;

			return probeRenderedConnectionPreview(
				container,
				activationKey,
				toValue(connectionPreview)?.activationKey,
			);
		}
		const {
			currentSnapshot,
			isSelectionActive,
			groupDragOffset,
			rollbackBlockUpdate,
			actionRegistry,
		} = blockDiagram;
		const diagramA11y = useDiagramA11yStore();
		const activePoolLane = useActivePoolLane();
		const { blockDiagramRef, blocks: engineBlocks, activeBlockId } = blockDiagram;
		const navigationAnnouncements = useNavigationAnnouncements({
			graph: () => diagramA11y.graph,
			root: () => toValue(blockDiagramRef),
			connectionId: () => props.currentConnectionId,
			selectedIds: () => toValue(highlitedBlockIds) ?? [],
			laneSelection: () => ({
				pool: (toValue(engineBlocks) ?? [])
					.find((block) => block.id === toValue(activeBlockId)),
				laneId: toValue(activePoolLane.selectedLaneId),
			}),
		});
		const identityKey = (id) => props.activeIdentityKey?.(id) ?? id;
		let lastIdentityKey = identityKey(toValue(activeBlockId));
		watch(activeBlockId, (after) => {
			const nextKey = identityKey(after);
			if (lastIdentityKey !== nextKey)
			{
				navigationAnnouncements.observeActive(after);
			}
			lastIdentityKey = nextKey;
		}, { flush: 'sync' });
		const observeSelection = () => {
			const offset = toValue(groupDragOffset);
			const dragging = toValue(isSelectionActive) || offset.x !== 0 || offset.y !== 0;
			navigationAnnouncements.observeSelection(toValue(highlitedBlockIds) ?? [], dragging);
		};
		watch([highlitedBlockIds, isSelectionActive, groupDragOffset], observeSelection, {
			deep: true,
			flush: 'sync',
		});
		watch(activePoolLane.selectedLaneId, (laneId) => {
			if (laneId !== null)
			{
				navigationAnnouncements.lane();
			}
		}, { flush: 'sync' });
		const onSearchTransition = (transition) => navigationAnnouncements.observeSearch(transition);
		const onSearchStateChanged = ({ opened }) => navigationAnnouncements.setSearchOpen(opened);
		blockDiagram.hooks.searchTransition.on(onSearchTransition);
		blockDiagram.hooks.searchStateChanged.on(onSearchStateChanged);
		onUnmounted(() => {
			blockDiagram.hooks.searchTransition.off(onSearchTransition);
			blockDiagram.hooks.searchStateChanged.off(onSearchStateChanged);
			navigationAnnouncements.dispose();
		});
		function navigationOrderWithAnnouncements(direction: string, id: ?string): ?string
		{
			const result = props.navigationOrder?.(direction, id) ?? null;
			if (['left', 'right', 'ArrowLeft', 'ArrowRight'].includes(direction))
			{
				const branchCount = processBranches(id, diagramA11y.graph).length;
				if (branchCount === 0)
				{
					navigationAnnouncements.noTarget(direction);
				}
				else
				{
					void nextTick(() => navigationAnnouncements.branch(id));
				}
			}
			else if (result === null && ['down', 'up', 'ArrowDown', 'ArrowUp'].includes(direction))
			{
				navigationAnnouncements.noTarget(direction);
			}

			return result;
		}
		const mediator = new BlockMediator();
		const insertNodeController = useInsertNodeIntoConnection({
			diagramStore,
			blockDiagram,
			selectedBlockIds: highlitedBlockIds,
			disabled: computed(() => props.disabled),
			createConnectionId: () => Text.getRandom(),
			now: () => Date.now(),
			scheduleSave: () => fetchUpdateDiagram(),
			syncSettingsWithDiagram: () => mediator.syncSettingsWithDiagram(),
			probeConnectionPreview,
		});
		const { startDragBlock, moveDragBlock, endDragBlock, pasteBlocks } = hooks;
		const {
			onStartDragBlock,
			onMoveDragBlock,
			onEndDragBlock,
			isRouteHitTestActive,
		} = insertNodeController;
		startDragBlock.on(onStartDragBlock);
		moveDragBlock.on(onMoveDragBlock);
		endDragBlock.on(onEndDragBlock);
		// After the insert controller: the lane is read from the position it publishes at the end of the drag.
		// Before onPasteBlocks below: a paste has its lanes written by the time its immediate save goes out.
		const { recordInsertedActivities } = useLaneMembership();
		onUnmounted(() => {
			startDragBlock.off(onStartDragBlock);
			moveDragBlock.off(onMoveDragBlock);
			endDragBlock.off(onEndDragBlock);
			insertNodeController.destroy();
		});

		const history = useHistory();
		const { isGraphDropped } = useGraphSwapRedraw({ diagramStore, blockDiagram, highlightedBlocks });

		const selectionBoxConfig = computed(() => {
			const selectedIds = toValue(highlitedBlockIds);
			const selectedBlocks = (selectedIds?.length)
				? toValue(blocks).filter((b) => selectedIds.includes(b.id))
				: []
			;

			let { left } = DEFAULT_SELECTION_PADDING;

			if (selectedBlocks.length > 0)
			{
				const minX = Math.min(...selectedBlocks.map((b) => b.position.x));
				const hasTriggerOnLeft = selectedBlocks.some((b) => (
					b.type === BLOCK_TYPES.TRIGGER
					&& Math.abs(b.position.x - minX) < 1
				));

				if (hasTriggerOnLeft)
				{
					left += SWITCHER_WIDTH;
				}
			}

			return {
				padding: { ...DEFAULT_SELECTION_PADDING, left },
				defaultBlockSize: DEFAULT_BLOCK_SIZE,
			};
		});
		const isWriteLocked = computed((): boolean => diagramStore.isWriteLocked);
		const { collapse, canCollapse } = useCollapseSelection();
		const canCollapseSelection = computed(() => !props.disabled && !toValue(isWriteLocked)
			&& diagramStore.templateBlockScope === null && canCollapse()
			&& toValue(highlitedBlockIds).length > 0);
		function collapseSelection(): void
		{
			if (toValue(canCollapseSelection))
			{
				closeContextMenu();
				void collapse([...toValue(highlitedBlockIds)]);
			}
		}
		const collapseSelectionBounds = computed(() => {
			const ids = toValue(highlitedBlockIds);
			if (ids.length <= 1)
			{
				return null;
			}

			const selectedIds = new Set(ids);
			const selected = toValue(blockDiagram.blocks).filter((block) => selectedIds.has(block.id)
				&& Number.isFinite(block.position?.x) && Number.isFinite(block.position?.y));
			if (selected.length === 0)
			{
				return null;
			}

			return {
				x: Math.min(...selected.map((block) => block.position.x)),
				y: Math.min(...selected.map((block) => block.position.y)),
			};
		});
		const collapseButtonStyle = computed(() => {
			const bounds = toValue(collapseSelectionBounds);
			if (toValue(isSelectionActive) || bounds === null)
			{
				return null;
			}

			const offset = toValue(groupDragOffset);
			const padding = toValue(selectionBoxConfig).padding;

			return {
				position: 'absolute',
				left: `${bounds.x + offset.x - padding.left}px`,
				top: `${bounds.y + offset.y - padding.top}px`,
				transform: 'translateY(-100%)',
				paddingBottom: 'var(--ui-space-stack-xs)',
			};
		});

		// The canvas owns the buffer, the new ids, the geometry, the highlight and the history
		// snapshot; what stays here is the domain: the id format, the activity references and the
		// ban on writing. A collapsed plate stands in for the blocks it hides, which cannot be selected,
		// so a copy of the selection carries them along.
		const copyPaste = useCopyPaste({
			createBlockId: createUniqueId,
			cloneContent: (content, ids) => {
				const refused = content.blocks.find((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
					&& (!isFeatureAvailable(FeatureCode.templateBlocks)
						|| !useTemplateBlocksStore().getDefinition(block.activity.Properties?.DefinitionId)));
				if (refused)
				{
					UI.Notification.Center.notify({
						content: Text.encode(getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_PASTE_REFUSED', {
							'#ID#': refused.activity.Properties?.DefinitionId ?? '',
						}) ?? ''),
					});
					throw new Error('TEMPLATE_BLOCK_DEFINITION_NOT_AVAILABLE');
				}

				return rewriteActivityIds(content, ids);
			},
			includeInFragment: (selectedIds: Array<string>): Array<string> => {
				return withCollapsedMembersIncluded(toValue(blockDiagram.blocks) ?? [], selectedIds);
			},
			canPaste: (): boolean => !toValue(isWriteLocked) && diagramStore.templateBlockScope === null,
		});

		/**
		 * What the two ways of adding a fragment share (TPL-01): the paste from the buffer and the
		 * insertion from the library. A group addition is one change of the diagram: a single save
		 * chain covers every added block and connection instead of racing one chain per block. Adding
		 * them raised both setters, and each scheduled a deferred save of the same change - that
		 * duplicate is what gets dropped here. Neither path leaves a pending save of an earlier change
		 * to throw away: the hook of the paste only fires on a non-empty one.
		 *
		 * The history snapshot and the highlight of what was added stay out of here on purpose: on the
		 * path of the buffer the canvas makes both itself, and a shared step would mean a second
		 * snapshot there - undoing one paste would take two presses.
		 */
		function afterFragmentAdded(addedBlocks: Array<Block>, addedConnections: Array<Connection>): void
		{
			for (const block of addedBlocks)
			{
				diagramStore.setBlockCurrentTimestamp(block);
			}

			for (const connection of addedConnections)
			{
				diagramStore.setConnectionCurrentTimestamp(connection.id);
			}

			void diagramStore.autosave();
			autosaveScheduler.cancel();
		}

		function onPasteBlocks(payload: DiagramPasteBlocksPayload): void
		{
			const { blocks: pastedBlocks, connections: pastedConnections } = payload;

			diagramStore.addMissingTemplateConstants(getSetupClipboardConstants(
				pastedBlocks,
				copyPasteBuffer.getContent()?.templateConstants,
				(block) => diagramStore.getSetupConstantIdsFromBlock(block),
			));
			afterFragmentAdded(pastedBlocks, pastedConnections);

			nextTick(() => {
				if (pastedBlocks.length === 1)
				{
					mediator.showNodeSettings(pastedBlocks[0]);
				}
			});
		}

		pasteBlocks.on(onPasteBlocks);
		onUnmounted(() => {
			pasteBlocks.off(onPasteBlocks);
		});

		const catalogStore = useCatalogStore();
		const frameCard = computed(() => findFrameCatalogCard(catalogStore.groups));
		const containerFromSelectionOptions = {
			minSize: computed(() => getFrameMinSize(toValue(frameCard)?.defaultSettings?.frameTextAlign)),
			padding: computed(() => toValue(selectionBoxConfig).padding),
			defaultBlockSize: DEFAULT_BLOCK_SIZE,
			isContainerBlock: (block: Block): boolean => isBackdropBlockType(block.type),
		};
		// A pool is a backdrop too: a new frame may not lie over one. With the flag it may lie over a frame,
		// the way an overlapping frame is declared to the canvas.
		const { createContainerFromSelection } = useSelectionContainer({
			...containerFromSelectionOptions,
			overlapping: useFrameCollapseFeature().isAvailable,
		});
		// The insertion of a fragment keeps the strict rule: any container of the scheme occupies the area.
		const { findOverlappingContainerIds } = useSelectionContainer(containerFromSelectionOptions);

		// Nothing was inserted, so the outcome of the previous insertion goes first: its warning and its
		// button would lead to the nodes of that insertion as if they were this one. The tag keeps a
		// repeated refusal from piling the warnings up.
		function reportContainerOverlap(): void
		{
			const message = getMessage(INSERT_CONTAINER_OCCUPIED_MESSAGE_ID);
			const toastStore = useToastStore();

			diagramStore.clearFragmentInsertOutcome();
			toastStore.clearByTag(INSERT_CONTAINER_OCCUPIED_TAG);
			toastStore.addWarning(message, INSERT_CONTAINER_OCCUPIED_TAG);
			LiveAnnouncer.announce(message);
		}

		// The second way of adding a fragment: no copy machine of its own, no copy buffer, the same
		// post-processing as the paste from the buffer.
		const { insertFragment } = useInsertFragment({
			diagramStore,
			blockDiagram,
			highlightedBlocks,
			history,
			afterFragmentAdded,
			reportOutcome: reportInsertOutcome,
			recordInsertedActivities,
			findOverlappingContainerIds,
			reportContainerOverlap,
		});

		// A selection taking the activities listed in its pools along asks once, for the whole selection;
		// a selection taking nothing along goes at once, with no await before the deletion.
		const handleDelete = async (): Promise<void> => {
			if (toValue(isWriteLocked))
			{
				return;
			}

			const selectedIds = toValue(highlitedBlockIds);
			if (selectedIds.length === 0)
			{
				return;
			}

			const plan = planPoolDelete(selectedIds, toValue(blockDiagram.blocks) ?? []);
			let ids = plan.deleteIds;
			if (plan.count > 0)
			{
				closeContextMenu();
				ids = await askPoolDeleteConsent(plan, {
					getBlocks: (): Array<Block> => toValue(blockDiagram.blocks) ?? [],
					isWriteLocked: (): boolean => toValue(isWriteLocked),
					focusFallbackSelector: CANVAS_ROOT_SELECTOR,
				});
			}

			if (ids === null || ids.length === 0 || toValue(isWriteLocked))
			{
				return;
			}

			if (diagramStore.templateBlockScope)
			{
				const candidate = diagramStore.prepareTemplateBlockEdit(
					diagramStore.templateBlockScope.definitionId,
					(after) => {
						Object.assign(after, {
							blocks: after.blocks.filter((block) => !ids.includes(block.id)),
							connections: after.connections.filter((connection) => {
								return !ids.includes(connection.sourceBlockId) && !ids.includes(connection.targetBlockId);
							}),
						});
						ids.forEach((id) => diagramStore.normalizeTemplateBlockEndpoints(after, id));
					},
				);
				if (!diagramStore.applyTemplateBlockEdit(candidate))
				{
					return;
				}

				ids.forEach((id) => mediator.hideCurrentBlockSettings(id));
				history.makeSnapshot();
				highlightedBlocks.clear();
				closeContextMenu();
				void diagramStore.saveDraftWithStatus(Runtime.clone(diagramStore.diagramData));

				return;
			}

			// The whole set in one synchronous pass: the snapshot below takes it as one step of the history.
			const settleFocus = trackFocusThroughDeletion(blockDiagram, ids);
			ids.forEach((id) => {
				diagramStore.deleteBlockById(id);
				mediator.hideCurrentBlockSettings(id);
			});

			history.makeSnapshot();
			highlightedBlocks.clear();
			closeContextMenu();
			settleFocus();
			fetchUpdateDiagram();
		};

		function handleCloseNodeSettings(): void
		{
			mediator.hideAllSettings({ shouldDiscardComplexSettings: true });
		}

		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.COLLAPSE_TO_BLOCK,
				preventDefault: false,
				handler: (event) => {
					if (toValue(canCollapseSelection))
					{
						event.preventDefault();
						collapseSelection();
					}
				},
			},
			{
				actionId: EDITOR_ACTION_ID.DELETE_BLOCK,
				handler: handleDelete,
			},
			{
				// Backspace is the second spelling of the same gesture, not a second action: an
				// action holds one combo, and this one stays a plain record - as it always was.
				keys: ['Backspace'],
				handler: handleDelete,
			},
			{
				actionId: EDITOR_ACTION_ID.CLOSE_NODE_SETTINGS,
				handler: handleCloseNodeSettings,
			},
		]);

		const { closeContextMenu } = useContextMenu();

		// A refused gesture leaves its own geometry in the block index of the canvas: the model was
		// never replaced, so the watcher that would rebuild the index never runs. Every block the
		// gesture reported differently from the model is taken back to the model - a resize reports
		// no moving block and a group drag reports several, so the whole reported set is compared
		// instead of a single id. Removal goes by block id, so the model block doubles as the
		// removal key where the gesture dropped it. The last call releases the command flag.
		function rollbackRefusedBlocks(attemptedBlocks: Block[]): void
		{
			const attemptedById = new Map(attemptedBlocks.map((block) => [block.id, block]));
			const actualById = new Map(toValue(blocksInStore).map((block) => [block.id, block]));

			for (const blockId of new Set([...attemptedById.keys(), ...actualById.keys()]))
			{
				const attemptedBlock = attemptedById.get(blockId) ?? null;
				const actualBlock = actualById.get(blockId) ?? null;

				if (attemptedBlock !== actualBlock)
				{
					rollbackBlockUpdate(attemptedBlock ?? actualBlock, actualBlock);
				}
			}

			rollbackBlockUpdate(null, null);
		}

		function applyScopeBlocks(newBlocks: Block[]): void
		{
			const { definitionId } = diagramStore.templateBlockScope;
			const geometry = diagramStore.applyTemplateBlockGeometry(definitionId, newBlocks);
			if (geometry !== null)
			{
				if (geometry)
				{
					fetchUpdateDiagram();
				}

				return;
			}

			const candidate = diagramStore.prepareTemplateBlockEdit(definitionId, (after) => {
				Object.assign(after, { blocks: Runtime.clone(newBlocks) });
				diagramStore.normalizeTemplateBlockEndpoints(after);
			});
			if (diagramStore.applyTemplateBlockEdit(candidate))
			{
				if (JSON.stringify(candidate.before) !== JSON.stringify(candidate.after))
				{
					fetchUpdateDiagram();
				}
			}
			else
			{
				blockDiagram.blocks.value = toValue(blocksInStore);
				void nextTick(() => rollbackRefusedBlocks(newBlocks));
			}
		}

		const blocks = computed({
			get(): Block[]
			{
				if (toValue(isGraphDropped))
				{
					return [];
				}

				return blocksToView(toValue(blocksInStore), canvasViewOffsetY(diagramStore));
			},
			set(newBlocks: Block[])
			{
				if (diagramStore.templateBlockScope)
				{
					// A lane layout is laid out on the root graph: a scope entered while it was being
					// published must not receive the root nodes as its own.
					if (poolLaneLayoutPublication.apply(newBlocks) !== undefined)
					{
						blockDiagram.blocks.value = toValue(blocksInStore);
						void nextTick(() => rollbackRefusedBlocks(newBlocks));

						return;
					}

					applyScopeBlocks(newBlocks);

					return;
				}

				// Reading a published version keeps the canvas live, so every graph edit it reports -
				// a move, a resize, an undo of the library - has to be refused here: the write lock is
				// the only thing standing between those gestures and the draft.
				if (toValue(isWriteLocked) || insertNodeController.interceptBlocksUpdate(newBlocks).handled)
				{
					rollbackRefusedBlocks(newBlocks);

					return;
				}

				// A lane layout is published to the engine as the model itself, so it goes to the store
				// untranslated and only the engine is handed the view back.
				const layoutBlocks = poolLaneLayoutPublication.apply(newBlocks);
				if (layoutBlocks !== undefined)
				{
					if (layoutBlocks === null)
					{
						rollbackRefusedBlocks(newBlocks);

						return;
					}
					diagramStore.setBlocks(layoutBlocks);
					const viewBlocks = blocksToView(diagramStore.blocks, canvasViewOffsetY(diagramStore));
					blockDiagram.blocks.value = viewBlocks;
					const { historyCurrentState } = blockDiagram;
					historyCurrentState.value.blocks = viewBlocks;
					// A preceding UPDATE in this tick must not suppress the full layout index rebuild.
					rollbackBlockUpdate(null, null);
					fetchUpdateDiagram();

					return;
				}

				// A member deleted while its frame is collapsed leaves the list of the frame in the same write.
				diagramStore.setBlocks(withoutMissingCollapsedMembers(
					blocksToModel(newBlocks, canvasViewOffsetY(diagramStore)),
				));
				fetchUpdateDiagram();
			},
		});
		// The engine names a deleted connection by id, and by the time it does the store no longer holds
		// it: keep what the store had right before the write to resolve that id back to its source port.
		// This leans on the engine writing connections before it reports the deletion; e2e
		// output-autolink-undo.spec.ts is what turns red if that order ever changes.
		let connectionsBeforeChange = [];
		// Blocks collapsed frames stand in for. The canvas rereads its indexes on every new map, so an
		// unchanged answer keeps the map it had.
		let lastHiddenBlocks = new Map();
		const hiddenBlocks = computed((): Map<string, string> => {
			const nextHiddenBlocks = buildHiddenBlocks(toValue(blocksInStore));
			if (!isSameHiddenBlocks(nextHiddenBlocks, lastHiddenBlocks))
			{
				lastHiddenBlocks = nextHiddenBlocks;
			}

			return lastHiddenBlocks;
		});
		// A block a collapsed frame stands in for is not drawn: the keyboard does not make it active.
		function isNavigableBlock(block: Block): boolean
		{
			return isDiagramNavigationNode(block) && !toValue(hiddenBlocks).has(block.id);
		}
		const frameOwnership = injectFrameOwnership() ?? provideFrameOwnership(blocksInStore);
		// One map changed in place: a new map would make the canvas reread the slot of every block.
		const blockLayers = reactive(new Map());
		watch([frameOwnership, hiddenBlocks], ([ownership, hidden]) => {
			syncBlockLayers(blockLayers, ownership.slotOf, hidden);
		}, { immediate: true });
		const connections = computed({
			get(): Connection[]
			{
				if (toValue(isGraphDropped))
				{
					return [];
				}

				return toValue(connectionsInStore);
			},
			set(newConnections: Connection[]): void
			{
				if (toValue(isWriteLocked))
				{
					return;
				}

				if (diagramStore.templateBlockScope)
				{
					const candidate = diagramStore.prepareTemplateBlockEdit(
						diagramStore.templateBlockScope.definitionId,
						(after) => {
							Object.assign(after, { connections: Runtime.clone(newConnections) });
						},
					);
					if (diagramStore.applyTemplateBlockEdit(candidate)
						&& JSON.stringify(candidate.before) !== JSON.stringify(candidate.after))
					{
						fetchUpdateDiagram();
					}

					return;
				}

				connectionsBeforeChange = toValue(connectionsInStore);
				diagramStore.setConnections(newConnections);
				fetchUpdateDiagram();
			},
		});

		const autosaveScheduler = createAutosaveScheduler(diagramStore.autosave);
		const onOutputSelectionChange = (event: BaseEvent): void => {
			applyOutputSelectionIntent(diagramStore, history, autosaveScheduler, event.getData());
		};
		const fetchUpdateDiagram = autosaveScheduler.schedule;
		diagramStore.setPendingSaveFlush(autosaveScheduler.flush, autosaveScheduler.schedule);
		onBeforeUnmount(() => {
			poolLaneLayoutPublication.dispose();
			autosaveScheduler.cancel();
			diagramStore.setPendingSaveFlush(null);
		});

		// The selection goes into the dialog through the door of useSaveToLibrary(), the same one the
		// menu of a single node uses; the buffer of the copying is not touched at all.
		const { canSaveToLibrary, saveToLibrary } = useSaveToLibrary();

		function saveSelectionToLibrary(): void
		{
			const fragment = selectFragmentForLibrary(
				toValue(blocks),
				toValue(connections),
				toValue(highlitedBlockIds),
			);

			closeContextMenu();
			if (fragment)
			{
				saveToLibrary(fragment.blocks, fragment.connections);
			}
		}

		function createFrameFromSelection(): void
		{
			if (diagramStore.templateBlockScope || toValue(isWriteLocked))
			{
				return;
			}

			const card = toValue(frameCard);

			closeContextMenu();
			const result = createContainerFromSelection((rect) => buildFrameBlockFromRect(card, rect));

			if (result.status === SELECTION_CONTAINER_STATUS.OCCUPIED)
			{
				UI.Notification.Center.notify({
					content: getMessage('BIZPROCDESIGNER_EDITOR_CREATE_FRAME_OCCUPIED_ERROR'),
					autoHideDelay: CREATE_FRAME_OCCUPIED_NOTIFICATION_DELAY,
				});
			}
			else if (result.status === SELECTION_CONTAINER_STATUS.CREATED)
			{
				afterNewBlockAdded(result.block);
				void diagramStore.updateBlockPublishStatus(result.block);
			}
		}

		const groupMenuItems = computed(() => {
			const items = [
				toEditorMenuItem('copy-group', COPY_GROUP_TEST_ID, toValue(copyPaste.copyMenuItem)),
			];

			// The item is offered only where it can do something: the feature is on and there is a
			// selection to save. It carries no hotkey of its own and gets no caption plate for one.
			if (canSaveToLibrary() && toValue(highlitedBlockIds).length > 0)
			{
				items.push({
					id: 'save-to-library',
					html: getContextMenuItemHtml(
						getMessage('BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_MENU_ITEM_SAVE'),
					),
					dataset: { testid: SAVE_TO_LIBRARY_TEST_ID },
					onclick: saveSelectionToLibrary,
				});
			}

			if (!toValue(isWriteLocked) && diagramStore.templateBlockScope === null && toValue(frameCard))
			{
				items.push({
					id: 'create-frame',
					html: getContextMenuItemHtml(getMessage('BIZPROCDESIGNER_EDITOR_GROUP_MENU_ITEM_CREATE_FRAME')),
					dataset: { testid: CREATE_FRAME_TEST_ID },
					onclick: createFrameFromSelection,
				});
			}

			if (!toValue(isWriteLocked))
			{
				items.push({
					id: 'delete-group',
					html: getContextMenuItemHtml(
						getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_DELETE'),
						formatComboCaption(actionRegistry.getCombo(EDITOR_ACTION_ID.DELETE_BLOCK)),
					),
					dataset: { testid: DELETE_GROUP_TEST_ID },
					onclick: handleDelete,
				});
			}

			if (toValue(canCollapseSelection))
			{
				items.push({
					id: 'collapse-to-block',
					html: getContextMenuItemHtml(
						getMessage('BIZPROCDESIGNER_EDITOR_GROUP_MENU_ITEM_COLLAPSE_TO_BLOCK'),
						formatComboCaption(actionRegistry.getCombo(EDITOR_ACTION_ID.COLLAPSE_TO_BLOCK)),
					),
					dataset: { testid: 'bizprocdesigner-group-menu-collapse-to-block' },
					onclick: collapseSelection,
				});
			}

			return items;
		});

		const pasteMenuItem = computed((): MenuItemOptions => {
			return toEditorMenuItem('paste', PASTE_TEST_ID, toValue(copyPaste.pasteMenuItem));
		});

		/**
		 * The library is opened by the only event there is for it, and the place the menu was called at
		 * travels with it: the window is not modal, so by the time a fragment is chosen the pointer is
		 * long gone and the place has to be remembered. The point comes from the item of the menu, that
		 * is in world coordinates, exactly as the paste next to it gets it.
		 */
		function openFragmentLibrary(point: BlockPosition): void
		{
			EventEmitter.emit(FRAGMENT_LIBRARY_EVENTS.OPEN, { point });
		}

		const insertFromLibraryMenuItem = computed((): ?MenuItemOptions => {
			if (diagramStore.templateBlockScope || !isFeatureAvailable(FeatureCode.componentLibrary))
			{
				return null;
			}

			return {
				id: INSERT_FROM_LIBRARY_ITEM_ID,
				html: getContextMenuItemHtml(
					getMessage('BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_MENU_ITEM_INSERT'),
				),
				dataset: { testid: INSERT_FROM_LIBRARY_TEST_ID },
				onclick: openFragmentLibrary,
			};
		});

		// Every ordinary input the node is dropped with carries its own block of the general settings
		// from the start: written here, it belongs to the drop itself, so the graph is saved with the
		// block even when the panel of the node is never opened. An input the node declares no action
		// for takes none, and that is not an error.
		function seedInputBaseSettings(block: Block): void
		{
			const seededBlocks = (block.ports ?? [])
				.filter((port: Port) => port.type === PORT_TYPES.input)
				.map((port: Port) => createInputBaseSettingsInActivity(block.activity, port.id))
				.filter((construction) => construction !== null)
			;

			if (seededBlocks.length > 0)
			{
				diagramStore.updateBlockActivityField(block.id, block.activity);
			}
		}

		/**
		 * What a node landing on the canvas does to itself, whichever way it got there - dropped by the
		 * pointer or added from the catalog by the keyboard. Both run it before the block is saved, so
		 * the graph reaches the server with the same block either way.
		 */
		function afterNewBlockAdded(block: Block): void
		{
			seedInputBaseSettings(block);
			autosaveScheduler.cancel();
		}

		function onDropNewBlock(block: Block): void
		{
			if (toValue(isWriteLocked))
			{
				return;
			}

			afterNewBlockAdded(block);
			if (diagramStore.templateBlockScope)
			{
				void diagramStore.saveDraftWithStatus();
			}
			else
			{
				void diagramStore.updateBlockPublishStatus(block);
			}
		}

		function onDeleteConnection(connectionId: string): void
		{
			if (toValue(isWriteLocked) || diagramStore.templateBlockScope)
			{
				return;
			}

			diagramStore.setConnectionCurrentTimestamp(connectionId);
			if (removeOrphanedAuxPorts())
			{
				history.makeSnapshot();
				fetchUpdateDiagram();
			}
			mediator.removeUnboundOutputPort(
				connectionsBeforeChange.find((connection) => connection.id === connectionId),
			);
		}

		function getFirstAuxPort(auxPorts: Array<Port>): Port
		{
			return auxPorts.reduce((first, port) => {
				const { title: firstTitle } = first;
				const { title: portTitle } = port;
				const a = parseInt(firstTitle.replaceAll(/\D/g, ''), 10) || 0;
				const b = parseInt(portTitle.replaceAll(/\D/g, ''), 10) || 0;

				return b < a ? port : first;
			});
		}

		function removeOrphanedAuxPorts(): boolean
		{
			if (toValue(isWriteLocked) || diagramStore.templateBlockScope)
			{
				return false;
			}

			let changed = false;

			for (const block of diagramStore.blocks)
			{
				const actionAuxPorts = getActionAuxPortsFromActivity(block.activity);
				const actionAuxPortIds = new Set(actionAuxPorts.keys());
				const connectedPortIds = getConnectedPortIds(diagramStore.connections, block.id);
				const auxPortIds = new Set(
					block.ports
						.filter((port) => port.type === PORT_TYPES.aux)
						.map((port) => port.id),
				);
				const connectedAuxPortIds = getUnconfiguredConnectedAuxPortIds(
					diagramStore.connections,
					block.id,
					auxPortIds,
					actionAuxPortIds,
				);
				const ports = syncPortsWithActionAuxPorts(block, actionAuxPorts, connectedAuxPortIds);
				if (ports !== block.ports)
				{
					diagramStore.setPorts(block.id, ports);
					changed = true;
				}

				const auxPorts = ports.filter(
					(port) => port.type === PORT_TYPES.aux && port.isActive !== false,
				);
				if (auxPorts.length <= 1)
				{
					continue;
				}

				const firstAuxPortId = getFirstAuxPort(auxPorts).id;

				const orphanedIds = new Set(
					auxPorts
						.filter((port) => {
							return shouldRemoveOrphanedAuxPort(
								port,
								firstAuxPortId,
								connectedPortIds,
								actionAuxPortIds,
							);
						})
						.map((port) => port.id),
				);

				if (orphanedIds.size > 0)
				{
					diagramStore.setPorts(
						block.id,
						ports.filter((port) => !orphanedIds.has(port.id)),
					);
					changed = true;
				}
			}

			return changed;
		}

		function onCreateConnection(connection: Connection): void
		{
			if (toValue(isWriteLocked) || diagramStore.templateBlockScope)
			{
				return;
			}

			diagramStore.setConnectionCurrentTimestamp(connection.id);
		}

		watch(currentSnapshot, () => {
			mediator.syncSettingsWithDiagram();
		});

		watch(
			[() => diagramStore.blocks, () => diagramStore.connections, () => diagramStore.graphRevision],
			(currentValues, previousValues) => {
				const revision = currentValues[2];
				const previousRevision = previousValues[2];
				const hasChangedPorts = removeOrphanedAuxPorts();
				if (hasChangedPorts && revision === previousRevision)
				{
					history.makeSnapshot();
					fetchUpdateDiagram();
				}
			},
		);

		// A wholesale graph swap (version view, restore, undo) leaves an open settings panel
		// showing a node of the graph that is gone.
		watch(() => diagramStore.graphRevision, () => {
			mediator.hideAllSettings({ shouldDiscardComplexSettings: false });
			// The undo stack still describes the replaced graph: redo would write a foreign schema
			// into the current draft, undo would restore the one loaded with the page. The swapped-in
			// graph becomes the only base point (makeSnapshot is deferred, so it reads the new state).
			history.clear();
			history.makeSnapshot();
		});

		// Shrinking back to one node opens nothing: the panel follows a click on a node, not the size
		// of the selection.
		watch(() => toValue(highlitedBlockIds).length, (count) => {
			if (count > 1 && mediator.isAnySettingsOpen())
			{
				mediator.hideAllSettings();
			}
		});

		const canvas = useCanvas();
		const { goToBlockById } = canvas;

		// The keyboard way of adding a node of the catalog, next to the insertion of a fragment: the
		// node lands clear of the scheme and the camera goes to it. What the drop of a node does to the
		// block - the base settings of its inputs and the dropped deferred save - is done here too.
		const { addCatalogNode } = useAddCatalogNode({
			diagramStore,
			blockDiagram,
			canvas,
			highlightedBlocks,
			afterBlockAdded: afterNewBlockAdded,
		});

		function onShowExpressionSource(event: BaseEvent): void
		{
			const blockId = event.getData()?.blockId;
			if (!blockId)
			{
				return;
			}

			highlightedBlocks.replace([blockId]);
			goToBlockById(blockId);
		}

		onMounted(() => {
			EventEmitter.subscribe(READABLE_EXPRESSION_SHOW_SOURCE_EVENT, onShowExpressionSource);
			EventEmitter.subscribe('bizprocdesigner:output-selection:change', onOutputSelectionChange);
			if (removeOrphanedAuxPorts())
			{
				history.makeSnapshot();
			}
		});

		onUnmounted(() => {
			EventEmitter.unsubscribe(READABLE_EXPRESSION_SHOW_SOURCE_EVENT, onShowExpressionSource);
			EventEmitter.unsubscribe('bizprocdesigner:output-selection:change', onOutputSelectionChange);
		});

		function onCanvasMouseDown(event: MouseEvent): void
		{
			// A press in the hand mode only moves the view: the panel stays open while the schema is looked over.
			if (event.button !== 0 || props.handMode)
			{
				return;
			}

			const target = event.target;
			if (target instanceof Element && target.closest(CONNECTION_ELEMENT_SELECTOR))
			{
				return;
			}

			mediator.hideAllSettings({ shouldDiscardComplexSettings: true });
		}

		function onCanvasKeyDown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter'
				|| props.notesMode
				|| event.target !== toValue(blockDiagram.blockDiagramRef)
				|| event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing)
			{
				return;
			}

			const activeId = toValue(blockDiagram.activeBlockId);
			const block = toValue(blocks).find((item) => item.id === activeId);
			if (!block || BLOCK_TYPES_WITHOUT_SETTINGS.includes(block.type))
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			highlightedBlocks.replace([block.id]);
			void mediator.showNodeSettings(block);
		}

		return {
			blocks,
			hiddenBlocks,
			blockLayers,
			connections,
			isConnectionRouteHitTestEnabled: isRouteHitTestActive,
			blockSlotNames: BLOCK_SLOT_NAMES,
			connectionSlotNames: CONNECTION_SLOT_NAMES,
			onDropNewBlock,
			highlitedBlockIds,
			isFeatureAvailable,
			groupMenuItems,
			selectionBoxConfig,
			getMessage,
			canCollapseSelection,
			collapseSelection,
			collapseButtonStyle,
			AirButtonStyle,
			ButtonSize,
			pasteMenuItem,
			insertFromLibraryMenuItem,
			insertFragment,
			addCatalogNode,
			onDeleteConnection,
			onCreateConnection,
			closeContextMenu,
			onCanvasMouseDown,
			isWriteLocked,
			isNavigableBlock,
			onRootContextMenu: activeNodeActions.onRootContextMenu,
			onRootPointerDown,
			onRootKeyDown,
			onRootFocus,
			pointerModality,
			nodeKeyShortcuts,
			navigationOrderWithAnnouncements,
		};
	},
	computed: {
		contextMenuItems(): Array<MenuItemOptions>
		{
			// The ban on writing closes the whole menu of the canvas: both items add nodes to the scheme.
			if (this.isWriteLocked)
			{
				return [];
			}

			return [
				this.pasteMenuItem,
				...(this.insertFromLibraryMenuItem ? [this.insertFromLibraryMenuItem] : []),
			];
		},
	},
	template: `
		<BlockDiagramEntity
			ref="blockDiagramEntity"
			:class="{ '--pointer-modality': pointerModality }"
			v-model:blocks="blocks"
			v-model:connections="connections"
			:hiddenBlocks="hiddenBlocks"
			:blockLayers="blockLayers"
			:connection-route-hit-test-enabled="isConnectionRouteHitTestEnabled"
			:disabled="disabled"
			:enableGrouping="enableGrouping"
			:contextMenuItems="contextMenuItems"
			:handMode="handMode"
			:navigableBlockFilter="isNavigableBlock"
			:navigationOrder="navigationOrder ? navigationOrderWithAnnouncements : null"
			:additionalAriaKeyshortcuts="nodeKeyShortcuts"
			@contextmenu="onRootContextMenu"
			@pointerdown="onRootPointerDown"
			@keydown="onRootKeyDown"
			@focus="onRootFocus"
			@update:handMode="$emit('update:handMode', $event)"
			@mousedown="onCanvasMouseDown"
			@dropNewBlock="onDropNewBlock"
			@createConnection="onCreateConnection"
			@deleteConnection="onDeleteConnection"
		>
			<template
				v-for="slotName in Object.values(blockSlotNames)"
				#[slotName]="{ block }"
			>
				<slot
					:name="slotName"
					:block="block"
				/>
			</template>

			<template
				v-for="slotName in Object.values(connectionSlotNames)"
				#[slotName]="{ connection }"
			>
				<slot
					:name="slotName"
					:connection="connection"
				/>
			</template>

			<template #group-selection-box>
				<ScopePins/>
				<GroupSelectionBox
					v-if="enableGrouping"
					:menuItems="groupMenuItems"
					:padding="selectionBoxConfig.padding"
					:defaultBlockSize="selectionBoxConfig.defaultBlockSize"
				/>
				<div
					v-if="enableGrouping && canCollapseSelection && collapseButtonStyle"
					:style="collapseButtonStyle"
					data-testid="bizprocdesigner-selection-collapse-to-block"
					@mousedown.stop
				>
					<UiButton
						:text="getMessage('BIZPROCDESIGNER_EDITOR_GROUP_MENU_ITEM_COLLAPSE_TO_BLOCK')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.OUTLINE"
						@click="collapseSelection"
					/>
				</div>

			</template>
		</BlockDiagramEntity>
	`,
};
