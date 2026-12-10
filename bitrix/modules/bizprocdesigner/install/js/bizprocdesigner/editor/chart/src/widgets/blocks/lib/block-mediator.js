import { FeatureCode } from 'bizprocdesigner.feature';
import { Event, Loc, Text } from 'main.core';
import { UI } from 'ui.notification';
import {
	useHistory,
	useHighlightedBlocks,
	useBlockDiagram,
	formatComboCaption,
	isSelectionModifier,
	rectsOverlap,
	CANVAS_ACTION_ID,
} from 'bizprocdesigner.block-diagram';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { nextTick, toValue } from 'ui.vue3';
import { type MenuItemOptions } from 'ui.vue3.components.menu';

import { useAgentHighlightStore } from '../../../entities/ai-assistant/stores/agent-highlight-store';
import { useAppStore } from '../../../entities/app';
import {
	computeFrameReorder,
	diagramStore as useDiagramStore,
	FRAME_REORDER_DIRECTION,
	isBlockActivated,
	nodeTitleEditServices,
	readFrameState,
	withCollapsedMembersIncluded,
	withCollapsedMembersRemapped,
} from '../../../entities/blocks';
import { useCommonNodeSettingsStore } from '../../../entities/common-node-settings';
import { EDITOR_ACTION_ID } from '../../../entities/hotkeys';
import { useTestRunStore } from '../../../entities/test-run';
import {
	useNodeSettingsStore,
	generateNextInputPortId,
	generateNextOutputPortId,
	areNodeSettingsDirty,
	getUnreachableOutputPortIds,
	isOutputReachableInAnyState,
} from '../../../entities/node-settings';
import {
	areComplexSettingsLoadedForBlock,
	getLiveComplexPorts,
} from '../../../entities/node-settings/utils/complex-block-view';
import { useFeature, useFrameCollapseFeature, useLoc } from '../../../shared/composables';
import {
	PORT_TYPES,
	BLOCK_TYPES,
	COMPLEX_NODE_PORT_LABELS,
	BLOCK_TYPES_WITHOUT_SETTINGS,
	isBackdropBlockType,
} from '../../../shared/constants';
import { announce } from '../../../shared/a11y';
import { beginCanvasFocusReturn, getCanvasFocusReturn } from '../../../shared/utils/canvas-action-focus';
import { parsePortTitle } from '../../../shared/utils';
import { useNodeDataInspectorStore } from '../../../shared/stores/node-data-inspector-store';
import {
	FocusAnchor,
	rescueFocus,
	releaseFocusFromSettings,
	trackFocusThroughDeletion,
} from '../../../shared/utils/focus-rescue';
import { useDefaultTitle } from '../../../features/catalog';
import {
	createInputBaseSettings,
	createInputBaseSettingsInActivity,
} from '../../../features/node-settings/lib/create-input-base-settings.ts';
import { useEditFrameContent } from '../../../features/blocks/composables/use-edit-frame-content';
import { useSaveToLibrary } from '../../../features/fragment-library';
import { MAX_POOL_LANES, canEditPoolLanes, laneCount, usePoolLanes } from '../../../features/pool-lanes';
import { useDataViewDefinitionStore } from '../../../features/data-view-editor';
import { getNodeDomId } from '../../../features/diagram-a11y';
import { type Block, type BlockId, type Connection, type Port, type PortId } from '../../../shared/types';
import { getContextMenuItemHtml } from './get-context-menu-item-html';
import { askPoolDeleteConsent, planPoolDelete, type PoolDeletePlan } from './pool-delete-consent';

const HIDE_SETTINGS_DELAY = 300;
const DRAG_THRESHOLD = 5;
const COPY_BLOCK_TEST_ID = 'bizprocdesigner-block-menu-copy';
const RENAME_NODE_TITLE_TEST_ID = 'bizprocdesigner-block-menu-rename';
const SAVE_TO_LIBRARY_TEST_ID = 'bizprocdesigner-block-menu-save-to-library';
const EDIT_FRAME_CONTENT_TEST_ID = 'bizprocdesigner-block-menu-edit-frame-content';
const ARRANGE_FRAME_CONTENT_TEST_ID = 'bizprocdesigner-block-menu-arrange-frame-content';
const FRAME_RAISE_TEST_ID = 'bizprocdesigner-block-menu-frame-raise';
const FRAME_LOWER_TEST_ID = 'bizprocdesigner-block-menu-frame-lower';
const TEST_RUN_TEST_ID = 'bizprocdesigner-block-menu-test-run';
const ADD_LANE_TEST_ID = 'bizprocdesigner-block-menu-add-lane';
const ADD_LANE_ABOVE_TEST_ID = 'bizprocdesigner-block-menu-add-lane-above';
const ADD_LANE_BELOW_TEST_ID = 'bizprocdesigner-block-menu-add-lane-below';
const ADD_LANE_LIMIT_TEST_ID = 'bizprocdesigner-block-menu-add-lane-limit';
const MOVE_LANE_UP_TEST_ID = 'bizprocdesigner-block-menu-move-lane-up';
const MOVE_LANE_DOWN_TEST_ID = 'bizprocdesigner-block-menu-move-lane-down';
const ADD_LANE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_ADD_LANE';
const ADD_LANE_ABOVE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_ADD_LANE_ABOVE';
const ADD_LANE_BELOW_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_ADD_LANE_BELOW';
const ADD_LANE_LIMIT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_ADD_LANE_LIMIT';
const MOVE_LANE_UP_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_MOVE_LANE_UP';
const MOVE_LANE_DOWN_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_POOL_ITEM_MOVE_LANE_DOWN';
const DELETE_BLOCK_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_DELETE';
// The menu of a pool sits next to the menus of its lanes, so its item says what goes.
const DELETE_POOL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE';
const DELETE_POOL_LANE_NOT_EMPTY_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETE_NOT_EMPTY_ERROR';
const POOL_DELETED_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETED_ANNOUNCE';
const POOL_DELETED_WITH_ACTIONS_ANNOUNCE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_DONE_ARIA';
// The caption of a lane always takes the focus, while the buttons of the header are shown on hover only.
const POOL_LANE_TITLE_SELECTOR = '.editor-chart-pool-lane__title';
const CANVAS_ROOT_SELECTOR = '.ui-block-diagram';

// withTransition: play the content change of the settings panel with a transition. Off by default,
// so a click on a node and the context menu keep showing the settings instantly.
type ShowNodeSettingsOptions = {
	withTransition?: boolean;
};

// The three items that add a lane differ only in their caption and in where the lane lands.
type AddLaneMenuItemOptions = {
	id: string;
	messageId: string;
	testId: string;
	insertIndex: number;
};

// The two items that reorder a lane differ only in their caption and in the neighbour it swaps with.
type MoveLaneMenuItemOptions = {
	id: string;
	messageId: string;
	testId: string;
	toIndex: number;
};

type HideAllSettingsOptions = {
	shouldDiscardComplexSettings?: boolean,
};

/**
 * What the menu of a frame needs of its content layout. The run settles on its own - its outcomes,
 * a throw included, are reported by whoever built the command - so the menu does not wait for it.
 */
export type FrameContentLayoutCommand = {
	+hasContent: (frameId: BlockId) => boolean,
	+run: (frameId: BlockId) => Promise<void>,
};

const getPortTitleNumber = (title: ?string): number => {
	const number = parsePortTitle(title)?.id;

	return Number.isFinite(number) ? number : 0;
};

export class BlockMediator
{
	#loc = null;
	#history = null;
	#appStore = null;
	#commonNodeSettingsStore = null;
	#complexNodeSettingsStore = null;
	#dataViewDefinitionStore = null;
	#blockDiagram = null;
	#nodeInspectorStore = null;
	#diagramStore = null;
	#copyPasteBuffer = null;
	#highlightedBlocks = null;
	#agentHighlightStore = null;
	#actionRegistry = null;
	#editFrameContent = null;
	#canEditFrameContent = null;
	#saveToLibrary = null;
	#canSaveToLibrary = null;
	#poolLanes = null;
	#isFrameCollapseAvailable = null;
	#clickStartX = 0;
	#clickStartY = 0;
	#isSelectionModifierPress = false;
	// The release of the last press made on this node, marked before any handler of the release runs.
	#pressRelease = null;
	#onPressRelease = null;
	// The show in flight, as a promise settled the moment it ends. Doubles as the guard against a
	// second show over the first one: while it is there the panel is being replaced already.
	#showInFlight = null;
	#clearSelectionTimeout = null;
	#onStartDragBlock = null;

	constructor()
	{
		this.#loc = useLoc();
		this.#history = useHistory();
		this.#appStore = useAppStore();
		this.#commonNodeSettingsStore = useCommonNodeSettingsStore();
		this.#complexNodeSettingsStore = useNodeSettingsStore();
		this.#dataViewDefinitionStore = useDataViewDefinitionStore();
		this.#diagramStore = useDiagramStore();
		this.#blockDiagram = useBlockDiagram();
		this.#copyPasteBuffer = this.#blockDiagram.copyPasteBuffer;
		this.#actionRegistry = this.#blockDiagram.actionRegistry;
		this.#highlightedBlocks = useHighlightedBlocks();
		this.#agentHighlightStore = useAgentHighlightStore();
		const editFrameContent = useEditFrameContent();
		this.#editFrameContent = editFrameContent.editFrameContent;
		this.#canEditFrameContent = editFrameContent.canEditFrameContent;
		const saveToLibrary = useSaveToLibrary();
		this.#saveToLibrary = saveToLibrary.saveToLibrary;
		this.#canSaveToLibrary = saveToLibrary.canSaveToLibrary;
		this.#poolLanes = usePoolLanes();
		this.#isFrameCollapseAvailable = useFrameCollapseFeature().isAvailable;

		this.#onStartDragBlock = (block) => {
			const settingsBlockId = this.#commonNodeSettingsStore.block?.id
				?? this.#complexNodeSettingsStore.block?.id;

			if (settingsBlockId && settingsBlockId !== block.value.id)
			{
				this.#highlightedBlocks.clear();
				this.#highlightedBlocks.add(settingsBlockId);
			}
		};
		this.#blockDiagram.hooks.startDragBlock.on(this.#onStartDragBlock);
		this.#nodeInspectorStore = useNodeDataInspectorStore();
	}

	/**
	 * Takes the mediator off the hooks of the diagram. A mediator owned by a component that leaves the
	 * canvas calls it as the component unmounts, so the diagram does not keep the handler and the mediator.
	 */
	destroy(): void
	{
		this.#blockDiagram.hooks.startDragBlock.off(this.#onStartDragBlock);
		this.#unwatchPressRelease();
	}

	isCurrentBlock(blockId: BlockId): boolean
	{
		return this.#commonNodeSettingsStore.isCurrentBlock(blockId)
			|| (this.#complexNodeSettingsStore.isShown && this.#complexNodeSettingsStore.isCurrentBlock(blockId));
	}

	isCurrentComplexBlock(blockId: BlockId): boolean
	{
		return this.#complexNodeSettingsStore.isShown && this.#complexNodeSettingsStore.isCurrentBlock(blockId);
	}

	// Whether the settings store holds the LOADED settings of this block, so its rules may answer for the
	// node. Deliberately not isCurrentComplexBlock(): fetchNodeSettings() marks the node as the current
	// one before the request and commits the block only after it, so in between the rules are an empty
	// map that would report every output of the node as unbound. The committed block tells the two
	// states apart.
	areSettingsLoadedForBlock(blockId: BlockId): boolean
	{
		return areComplexSettingsLoadedForBlock(blockId, this.#complexNodeSettingsStore);
	}

	hideAllSettings(options: HideAllSettingsOptions = {}): Promise<void>
	{
		const { shouldDiscardComplexSettings = false } = options;
		if (shouldDiscardComplexSettings)
		{
			this.#publishComplexSettingsDiscard();
		}

		return new Promise((resolve) => {
			const focusReturn = getCanvasFocusReturn();
			if (!focusReturn)
			{
				this.#returnFocusToCanvas();
			}
			this.#appStore.hideRightPanel();
			this.#resetSettingsState();
			void nextTick(() => focusReturn?.complete());

			setTimeout(() => resolve(), HIDE_SETTINGS_DELAY);
		});
	}

	// Closing for good, not replacing: focus goes where the cross and Escape send it. The rescue of
	// #resetSettingsState() would hand it to the panel section, which unmounts right after.
	#returnFocusToCanvas(): void
	{
		releaseFocusFromSettings([toValue(this.#blockDiagram.blockDiagramRef)]);
	}

	#publishComplexSettingsDiscard(): void
	{
		const { block: complexBlock, nodeSettings } = this.#complexNodeSettingsStore;
		if (!complexBlock || !nodeSettings)
		{
			return;
		}

		const isDiagramChanged = this.#complexNodeSettingsStore.discardFormSettings();
		if (isDiagramChanged)
		{
			void this.#diagramStore.saveDraftWithStatus();
		}
	}

	#resetSettingsState(): void
	{
		// The form living in the panel goes away with the state, so a focus left inside it must not
		// fall through to <body>.
		rescueFocus(FocusAnchor.settingsPanel);
		this.#commonNodeSettingsStore.hideSettings();
		this.#complexNodeSettingsStore.toggleVisibility(false);
		this.#complexNodeSettingsStore.reset();
	}

	hideCurrentBlockSettings(blockId: BlockId): void
	{
		if (this.isCurrentBlock(blockId))
		{
			this.hideAllSettings();
		}
	}

	/**
	 * The show in flight as a promise settled the moment it ends, and null when the mediator is free.
	 * Meant for a caller that can afford to wait its turn — the automatic series over the nodes an
	 * agent has just added: a step of it refused by the guard below is lost for good, and the last of
	 * those steps is the result of the build the user is waiting for. A click of the user asks nothing
	 * of this and keeps taking the refusal, the way it always did.
	 */
	getShowInFlight(): ?Promise<void>
	{
		return this.#showInFlight;
	}

	async showNodeSettings(block: Block, options: ShowNodeSettingsOptions): Promise<boolean>
	{
		if (BLOCK_TYPES_WITHOUT_SETTINGS.includes(toValue(block).type))
		{
			this.hideAllSettings({ shouldDiscardComplexSettings: true });

			return false;
		}

		if (this.#showInFlight !== null)
		{
			return false;
		}

		let settleShow = null;
		this.#showInFlight = new Promise((resolve) => {
			settleShow = resolve;
		});

		try
		{
			if (toValue(block).type === BLOCK_TYPES.TEMPLATE_BLOCK
				&& useFeature().isFeatureAvailable(FeatureCode.templateBlocks))
			{
				// The usage takes the panel at once, and a save of the node in flight would write its answer
				// into the node the panel holds when it lands - the usage. The click waits for the save.
				if (this.#complexNodeSettingsStore.isSaving)
				{
					return false;
				}

				const scope = this.#diagramStore.templateBlockScope;
				const sourceDefinitionId = this.#diagramStore.nodeDefinitionIdOf(block.id);
				const generation = this.#complexNodeSettingsStore.panelGeneration;
				if (!await this.#shouldSwitchToBlock()
					|| scope !== this.#diagramStore.templateBlockScope
					|| generation !== this.#complexNodeSettingsStore.panelGeneration)
				{
					return false;
				}
				this.#resetSettingsState();
				this.#appStore.showRightPanel();
				this.#complexNodeSettingsStore.showTemplateBlockSettings(block);
				this.#nodeInspectorStore.setBlock(block, sourceDefinitionId);

				return true;
			}

			// The serving panel is declared by the server, never derived from the block type or
			// from the set of its properties; an absent marker keeps the legacy form.
			if (toValue(block).node?.servedByUnifiedPanel === true)
			{
				return await this.showComplexNodeSettings(block, options);
			}

			return await this.showCommonNodeSettings(block, options);
		}
		finally
		{
			this.#showInFlight = null;
			settleShow();
		}
	}

	async showCommonNodeSettings(block: Block, options: ShowNodeSettingsOptions): Promise<boolean>
	{
		const sourceScope = this.#diagramStore.templateBlockScope;
		const sourceDefinitionId = this.#diagramStore.nodeDefinitionIdOf(block.id);
		const sourceNodeIdentity = this.#diagramStore.captureNodeIdentity(sourceDefinitionId, block.id, block);
		const generation = this.#commonNodeSettingsStore.panelGeneration;
		const complexGeneration = this.#complexNodeSettingsStore.panelGeneration;
		const shouldSwitch = await this.#shouldSwitchToBlock();
		if (!shouldSwitch || sourceScope !== this.#diagramStore.templateBlockScope
			|| generation !== this.#commonNodeSettingsStore.panelGeneration
			|| complexGeneration !== this.#complexNodeSettingsStore.panelGeneration)
		{
			return false;
		}

		if (!this.#commonNodeSettingsStore.isVisible)
		{
			this.#resetSettingsState();
			this.#appStore.showRightPanel();
		}

		const panelGeneration = this.#commonNodeSettingsStore.panelGeneration;
		await useDefaultTitle().waitForCatalog();
		if (sourceScope !== this.#diagramStore.templateBlockScope
			|| panelGeneration !== this.#commonNodeSettingsStore.panelGeneration)
		{
			return false;
		}
		this.#commonNodeSettingsStore.showSettings(block, {
			...options,
			definitionId: sourceDefinitionId,
			sourceNodeIdentity,
		});
		this.#nodeInspectorStore.setBlock(block, sourceDefinitionId);

		return true;
	}

	async showComplexNodeSettings(block: Block, options: ShowNodeSettingsOptions): Promise<boolean>
	{
		const sourceScope = this.#diagramStore.templateBlockScope;
		const sourceDefinitionId = this.#diagramStore.nodeDefinitionIdOf(block.id);
		const sourceNodeIdentity = this.#diagramStore.captureNodeIdentity(sourceDefinitionId, block.id, block);
		const generation = this.#commonNodeSettingsStore.panelGeneration;
		const complexGeneration = this.#complexNodeSettingsStore.panelGeneration;
		const shouldSwitch = await this.#shouldSwitchToBlock();
		if (!shouldSwitch || sourceScope !== this.#diagramStore.templateBlockScope
			|| generation !== this.#commonNodeSettingsStore.panelGeneration
			|| complexGeneration !== this.#complexNodeSettingsStore.panelGeneration)
		{
			return false;
		}

		if (this.#complexNodeSettingsStore.isShown)
		{
			// The load takes down the header, the tabs, the content and the footer at once, so a focus
			// left inside them would land on <body>. Whoever asked for the show, the user working in
			// the panel that is being replaced keeps a place to stand. The branch below replaces the
			// state instead, and rescues the focus itself.
			rescueFocus(FocusAnchor.settingsPanel);
		}
		else
		{
			this.#resetSettingsState();
			this.#appStore.showRightPanel();
			this.#complexNodeSettingsStore.toggleVisibility(true);
		}

		this.#nodeInspectorStore.setBlock(block, sourceDefinitionId);

		const loading = this.#complexNodeSettingsStore.fetchNodeSettings(
			block,
			useDefaultTitle().resolveDefaultTitle(block.activity),
			{ ...options, sourceNodeIdentity },
		);
		const panelGeneration = this.#complexNodeSettingsStore.panelGeneration;
		const loaded = await loading;
		if (!loaded || sourceScope !== this.#diagramStore.templateBlockScope
			|| panelGeneration !== this.#complexNodeSettingsStore.panelGeneration)
		{
			return false;
		}
		this.syncSettingsWithDiagram();

		return true;
	}

	#areComplexNodeSettingsDirty(block: Block): boolean
	{
		const { ports, nodeSettings, prevSavedNodeSettings, prevSavedPorts } = this.#complexNodeSettingsStore;

		return areNodeSettingsDirty({
			nodeSettings,
			prevSavedNodeSettings,
			ports,
			prevSavedPorts,
			blockPorts: block.ports,
		});
	}

	getCtxMenuItemShowSettings(block: Block): MenuItemOptions
	{
		return {
			id: 'showSettings',
			text: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_OPEN'),
			onclick: async () => {
				const focusReturn = getCanvasFocusReturn();
				focusReturn?.handoff('window');
				if (!await this.showNodeSettings(block))
				{
					focusReturn?.complete();
				}
			},
		};
	}

	getCtxMenuItemToggleActivation(block: Block): MenuItemOptions
	{
		const isActivated = isBlockActivated(block);

		return {
			id: 'toggleActivation',
			text: isActivated
				? this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_DEACTIVATE')
				: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_ACTIVATE'),
			onclick: () => {
				this.#diagramStore.toggleBlockActivation(block.id);
			},
		};
	}

	getCtxMenuItemDeleteBlock(block: Block, messageId: string = DELETE_BLOCK_MESSAGE_ID): MenuItemOptions
	{
		const itemId = 'deleteBlock';

		return {
			id: itemId,
			// The caption is read while the item is built, never cached: the combo of the action is
			// data and changes without the menu being assembled from scratch.
			html: getContextMenuItemHtml(
				this.#loc.getMessage(messageId),
				formatComboCaption(this.#actionRegistry.getCombo(EDITOR_ACTION_ID.DELETE_BLOCK)),
			),
			onclick: () => {
				this.#deleteBlock(block);
			},
		};
	}

	#deleteBlock(block: Block): void
	{
		const focusReturn = getCanvasFocusReturn();
		if (this.#diagramStore.isScopeBlock(block.id))
		{
			const settleScopeFocus = trackFocusThroughDeletion(this.#blockDiagram, [block.id]);
			if (this.#diagramStore.deleteBlockById(block.id))
			{
				this.hideCurrentBlockSettings(block.id);
				this.#history.makeSnapshot();
				this.#diagramStore.scheduleDraftSave();
				settleScopeFocus();
				focusReturn?.complete({ removed: true });
			}
			else
			{
				MessageBox.alert(this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DEPENDENCIES'));
			}

			return;
		}

		const settleFocus = trackFocusThroughDeletion(this.#blockDiagram, [block.id]);
		this.#closeSettingsOfDeletedBlock(block.id);
		this.#blockDiagram.deleteBlockById(block.id);
		settleFocus();
		focusReturn?.complete({ removed: true });
	}

	// One synchronous pass over the whole set, the way the canvas deletes a selection: the store takes the
	// blocks away past the hook of the engine, which would copy the whole graph for the history once per
	// block, and the single snapshot makes the set one step of the history.
	#deleteBlocks(blockIds: Array<BlockId>): void
	{
		const focusReturn = getCanvasFocusReturn();
		const settleFocus = trackFocusThroughDeletion(this.#blockDiagram, blockIds);
		blockIds.forEach((blockId: BlockId): void => {
			this.#closeSettingsOfDeletedBlock(blockId);
			this.#diagramStore.deleteBlockById(blockId);
		});
		this.#history.makeSnapshot();
		this.#diagramStore.scheduleDraftSave();
		settleFocus();
		focusReturn?.complete({ removed: true });
	}

	#closeSettingsOfDeletedBlock(blockId: BlockId): void
	{
		const isCurrentComplexBlock = this.isCurrentComplexBlock(blockId);
		this.hideCurrentBlockSettings(blockId);
		if (isCurrentComplexBlock)
		{
			this.resetComplexBlockSettings();
		}
	}

	// The run saves the draft before it starts, so the write lock takes this item away the same way
	// it takes the other editing ones.
	getCtxMenuItemTestRun(block: Block): MenuItemOptions | null
	{
		const isTestRunOffered = useFeature().isFeatureAvailable(FeatureCode.testRun)
			&& this.#diagramStore.canPublish
			&& !this.#diagramStore.isWriteLocked
		;

		if (!isTestRunOffered)
		{
			return null;
		}

		return {
			id: 'testRun',
			text: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_ITEM_TEST_RUN'),
			dataset: { testid: TEST_RUN_TEST_ID },
			onclick: () => {
				useTestRunStore().openDialog(block.id);
			},
		};
	}

	getCommonBlockMenuOptions(block: Block): Array<MenuItemOptions>
	{
		// Saving reads the scheme and writes nothing (see useSaveToLibrary), so it stands beside copying
		// in both sets.
		const saveToLibrary = this.#canSaveToLibrary()
			? [this.getCtxMenuItemSaveToLibrary(block)]
			: []
		;

		if (this.#diagramStore.isWriteLocked)
		{
			return [
				this.getCtxMenuItemShowSettings(block),
				this.getCtxMenuItemCopyBlock(block),
				...saveToLibrary,
			];
		}

		return [
			this.getCtxMenuItemShowSettings(block),
			this.getCtxMenuItemToggleActivation(block),
			this.getCtxMenuItemCopyBlock(block),
			...saveToLibrary,
			this.getCtxMenuItemDeleteBlock(block),
		];
	}

	getSettingsBlockMenuOptions(block: Block): Array<MenuItemOptions>
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return [
				this.getCtxMenuItemCopyBlock(block),
			];
		}

		return [
			this.getCtxMenuItemCopyBlock(block),
			this.getCtxMenuItemDeleteBlock(block),
		];
	}

	// The menu of a frame is assembled here beside the other block menus, so the write lock trims it
	// the same way: the frame keeps its own set of items, but renaming and deleting leave it under
	// the lock instead of reaching the actions behind them.
	//
	// The layout service comes from the caller: the menu is computed outside `setup()`, and the
	// composable behind the service can only be created there.
	getFrameBlockMenuOptions(block: Block, frameContentLayout: ?FrameContentLayoutCommand): Array<MenuItemOptions>
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return [
				this.getCtxMenuItemCopyBlock(block),
			];
		}

		const items = [];

		const arrangeContent = this.getCtxMenuItemArrangeFrameContent(block, frameContentLayout);
		if (arrangeContent !== null)
		{
			items.push(arrangeContent);
		}

		// The item is here even on a frame without a content area: turning the area on is part of
		// the way into editing, so the menu opens the same editor as the button and the double
		// click do. Where that way is closed the item goes with it, instead of opening a menu that
		// does nothing. The content of a collapsed frame is out of sight, and so out of editing.
		if (this.#canEditFrameContent() && !readFrameState(block.node).collapsed)
		{
			items.push(this.getCtxMenuItemEditFrameContent(block.id));
		}

		const frameRaise = this.getCtxMenuItemFrameRaise(block);
		const frameLower = this.getCtxMenuItemFrameLower(block);
		if (frameRaise !== null && frameLower !== null)
		{
			items.push(frameRaise, frameLower);
		}

		items.push(
			this.getCtxMenuItemRenameNodeTitle(block.id),
			this.getCtxMenuItemCopyBlock(block),
			this.getCtxMenuItemDeleteBlock(block),
		);

		return items;
	}

	getCtxMenuItemFrameRaise(block: Block): MenuItemOptions | null
	{
		return this.#getFrameReorderMenuItem(block, {
			id: 'frameRaise',
			messageId: 'BIZPROCDESIGNER_EDITOR_FRAME_MENU_RAISE',
			testId: FRAME_RAISE_TEST_ID,
			direction: FRAME_REORDER_DIRECTION.UP,
		});
	}

	getCtxMenuItemFrameLower(block: Block): MenuItemOptions | null
	{
		return this.#getFrameReorderMenuItem(block, {
			id: 'frameLower',
			messageId: 'BIZPROCDESIGNER_EDITOR_FRAME_MENU_LOWER',
			testId: FRAME_LOWER_TEST_ID,
			direction: FRAME_REORDER_DIRECTION.DOWN,
		});
	}

	#getFrameReorderMenuItem(
		block: Block,
		options: { id: string, messageId: string, testId: string, direction: string },
	): MenuItemOptions | null
	{
		if (this.#diagramStore.isWriteLocked || !toValue(this.#isFrameCollapseAvailable))
		{
			return null;
		}

		// Blocks hidden behind a collapsed frame are not on the canvas, so the frame steps past none of them.
		const computeReorder = (): ?Map<BlockId, number> => computeFrameReorder(
			this.#getVisibleBlocks(),
			block.id,
			options.direction,
			(first: Block, second: Block): boolean => this.#blocksIntersect(first, second),
		);

		return {
			id: options.id,
			text: this.#loc.getMessage(options.messageId),
			// Read when the menu opens, not when the frame renders: the step depends on the whole scheme.
			get disabled(): boolean
			{
				return computeReorder() === null;
			},
			dataset: { testid: options.testId },
			// main.popup calls onclick of a disabled item too.
			onclick: (): void => {
				const reorder = computeReorder();
				if (reorder !== null)
				{
					this.#applyFrameReorder(reorder);
				}
			},
		};
	}

	// One replacement of the whole list and one history step; the canvas reports the replacement
	// to the editor, which schedules the autosave.
	#applyFrameReorder(reorder: Map<BlockId, number>): void
	{
		const blocks = toValue(this.#blockDiagram.blocks) ?? [];
		const nextBlocks = blocks.map((block: Block): Block => {
			if (!reorder.has(block.id))
			{
				return block;
			}

			return { ...block, node: { ...block.node, frameZOrder: reorder.get(block.id) } };
		});

		this.#blockDiagram.replaceBlocks(nextBlocks);
		this.#history.makeSnapshot();
	}

	#getVisibleBlocks(): Array<Block>
	{
		const blocks = toValue(this.#blockDiagram.blocks) ?? [];
		const hiddenBlocks = toValue(this.#blockDiagram.hiddenBlocks);

		return hiddenBlocks?.size > 0 ? blocks.filter((block: Block) => !hiddenBlocks.has(block.id)) : blocks;
	}

	#blocksIntersect(first: Block, second: Block): boolean
	{
		return rectsOverlap(this.#getBlockRect(first), this.#getBlockRect(second));
	}

	// The model position with the model size; the measured size stands in only for a block the model
	// keeps none for.
	#getBlockRect(block: Block): { x: number, y: number, width: number, height: number }
	{
		const measured = toValue(this.#blockDiagram.blocksRectMap)?.[block.id];

		return {
			x: block.position?.x ?? 0,
			y: block.position?.y ?? 0,
			width: block.dimensions?.width ?? measured?.width ?? 0,
			height: block.dimensions?.height ?? measured?.height ?? 0,
		};
	}

	/**
	 * One item where the pool is already at its ceiling, in both menus, in place of the ones that add.
	 *
	 * What the shared rule closes is left out of the menu entirely, while the ceiling - asked here,
	 * and only here - replaces the items with one that explains itself.
	 */
	#getAddPoolLaneItems(pool: Block, available: Array<MenuItemOptions>): Array<MenuItemOptions>
	{
		if (!canEditPoolLanes())
		{
			return [];
		}

		return this.#poolLanes.canAddLane(pool) ? available : [this.getCtxMenuItemAddLaneLimit()];
	}

	// The write lock trims the menu of a pool the way it trims a frame; the content editing item has
	// no counterpart here - the content area belongs to the frame alone.
	getPoolBlockMenuOptions(block: Block): Array<MenuItemOptions>
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return [
				this.getCtxMenuItemCopyBlock(block),
			];
		}

		return [
			...this.#getAddPoolLaneItems(block, [this.getCtxMenuItemAddLane(block)]),
			this.getCtxMenuItemRenameNodeTitle(block.id),
			this.getCtxMenuItemCopyBlock(block),
			{
				...this.getCtxMenuItemDeleteBlock(block, DELETE_POOL_MESSAGE_ID),
				onclick: () => {
					void this.deletePool(block);
				},
			},
		];
	}

	/**
	 * The menu of a lane inserts and reorders: the name is edited by the pencil and the lane is deleted by
	 * the cross, both standing on the lane itself. The reorder stays at the ceiling of the lanes, where the
	 * items that add give way to the one of the limit. `onLaneMoved` hears of the lane of a chosen item as
	 * soon as it is chosen, whatever the outcome of the move - moved, refused, unavailable or unchanged -
	 * so the focus can be put back on the lane: a move that is written is written before it, the save
	 * goes on after it.
	 */
	getPoolLaneMenuOptions(
		block: Block,
		laneIndex: number,
		onLaneMoved?: (laneId: string) => void,
	): Array<MenuItemOptions>
	{
		const laneId = block.node?.poolLanes?.[laneIndex]?.id;
		if (!laneId || !canEditPoolLanes())
		{
			return [];
		}

		return [
			...this.#getAddPoolLaneItems(block, [
				this.getCtxMenuItemAddLaneAbove(block, laneIndex),
				this.getCtxMenuItemAddLaneBelow(block, laneIndex),
			]),
			this.getCtxMenuItemMoveLaneUp(block, laneIndex, onLaneMoved),
			this.getCtxMenuItemMoveLaneDown(block, laneIndex, onLaneMoved),
		];
	}

	/**
	 * The cross of a lane, offered on every lane. A lane holding nodes stays, the only one too, and the
	 * refusal says what to do. A pool is its lanes, so the cross of the only empty one takes the pool
	 * itself away, the way the item deleting the pool does.
	 */
	async deletePoolLane(
		block: Block,
		laneId: string,
	): Promise<'lane-deleted' | 'pool-deleted' | 'refused' | 'unavailable'>
	{
		const current = this.#currentPoolLane(block.id, laneId);
		if (!current)
		{
			return 'unavailable';
		}

		const result = await this.#poolLanes.deleteLane(current.pool, current.index);
		if (result === 'deleted')
		{
			return 'lane-deleted';
		}

		if (result === 'not-empty')
		{
			UI.Notification.Center.notify({
				content: Text.encode(this.#loc.getMessage(DELETE_POOL_LANE_NOT_EMPTY_MESSAGE_ID) ?? ''),
			});

			return 'refused';
		}

		if (result === 'last-lane')
		{
			await this.deletePool(current.pool);

			return 'pool-deleted';
		}

		return 'unavailable';
	}

	/**
	 * The one way a pool leaves the scheme on purpose: the trash of its header, the item of its menu and
	 * the cross of its only empty lane all come here. The activities listed in its lanes go along with it,
	 * once the person agrees to it in a window; a pool listing none goes without asking, right away. The
	 * deletion is one step of the history, the pool with its lanes, the listed activities and their
	 * connections; it is announced once the draft is saved. The focus the deleted pool took away with it
	 * goes to the canvas; a focus standing elsewhere on the page is left where it is.
	 */
	async deletePool(pool: Block): Promise<boolean>
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return false;
		}

		const focusReturn = getCanvasFocusReturn() ?? beginCanvasFocusReturn({
			root: toValue(this.#blockDiagram.blockDiagramRef),
			blockId: pool.id,
			source: 'mouse-action',
		});
		const plan = planPoolDelete([pool.id], toValue(this.#blockDiagram.blocks) ?? []);
		if (plan.count > 0)
		{
			focusReturn.handoff('window');
		}
		// Nothing to ask about keeps the deletion synchronous: no await stands before it.
		const blockIds = plan.count === 0 ? plan.deleteIds : await this.#askPoolDeleteConsent(pool, plan);
		if (blockIds === null || blockIds.length === 0)
		{
			await nextTick();
			focusReturn.complete();

			return false;
		}

		// The focus goes with the deletion, before the save: the save may take its time, and the focus
		// would stay on a button leaving with the pool, or in the body, for as long.
		this.#deleteBlocks(blockIds);

		const saved = await this.#diagramStore.saveDraftWithStatus();
		if (saved)
		{
			const deletedIds = new Set(blockIds);
			const count = plan.memberIds.filter((blockId: BlockId): boolean => deletedIds.has(blockId)).length;
			announce(this.#getPoolDeletedMessage(pool, count));
		}

		return Boolean(saved);
	}

	// A refusal leaves the focus where the window was opened from; a menu closed along the way gives it to
	// the pool itself, to the caption of its first lane, and a pool that cannot take it to the canvas.
	#askPoolDeleteConsent(pool: Block, plan: PoolDeletePlan): Promise<?Array<BlockId>>
	{
		const poolSelector = `#${CSS.escape(getNodeDomId(pool.id))}`;

		return askPoolDeleteConsent(plan, {
			getBlocks: (): Array<Block> => toValue(this.#blockDiagram.blocks) ?? [],
			isWriteLocked: (): boolean => this.#diagramStore.isWriteLocked,
			focusFallbackSelector: [`${poolSelector} ${POOL_LANE_TITLE_SELECTOR}`, CANVAS_ROOT_SELECTOR],
		});
	}

	#getPoolDeletedMessage(pool: Block, count: number): string
	{
		// the name the user gave the pool; an empty one falls back to the node type, as EditNodeTitle saves it
		const title = pool.activity?.Properties?.Title || pool.node?.title || '';
		if (count === 0)
		{
			return this.#loc.getMessage(POOL_DELETED_ANNOUNCE_MESSAGE_ID, { '#TITLE#': title }) ?? '';
		}

		return Loc.getMessagePlural(
			POOL_DELETED_WITH_ACTIONS_ANNOUNCE_MESSAGE_ID,
			count,
			{ '#TITLE#': title, '#COUNT#': count },
		) ?? '';
	}

	#currentPoolLane(poolId: BlockId, laneId: string): ?{ pool: Block, index: number }
	{
		if (!canEditPoolLanes())
		{
			return null;
		}

		const pool = (toValue(this.#blockDiagram.blocks) ?? []).find((block) => block.id === poolId);
		if (pool?.type !== BLOCK_TYPES.POOL)
		{
			return null;
		}

		const index = (pool.node?.poolLanes ?? []).findIndex((lane) => lane.id === laneId);

		return index === -1 ? null : { pool, index };
	}

	getCtxMenuItemCopyBlock(block: Block): MenuItemOptions
	{
		const itemId = 'copyBlock';

		return {
			id: itemId,
			html: getContextMenuItemHtml(
				this.#loc.getMessage('UI_BLOCK_DIAGRAM_CONTEXT_MENU_ITEM_COPY'),
				formatComboCaption(this.#actionRegistry.getCombo(CANVAS_ACTION_ID.COPY)),
			),
			dataset: { testid: COPY_BLOCK_TEST_ID },
			onclick: (): void => {
				const blocks = this.#withCollapsedMembers(block);
				const isOverlapping = toValue(this.#isFrameCollapseAvailable);
				this.#copyPasteBuffer.setContent({
					blocks,
					// Written here, while the original is still on the canvas: the paste reads the flags
					// from the buffer, and a container copied and then deleted has nothing left on the
					// canvas to be asked about. Without them the copy is pasted as an ordinary block and
					// the non-overlap rule pushes it off the nodes it was drawn over.
					backdropIds: blocks.filter((copied) => isBackdropBlockType(copied.type)).map(({ id }) => id),
					overlappingIds: isOverlapping
						? blocks.filter((copied) => copied.type === BLOCK_TYPES.FRAME).map(({ id }) => id)
						: [],
					connections: blocks.length > 1 ? this.#connectionsWithin(blocks) : [],
				});
			},
		};
	}

	// A collapsed plate stands in for the blocks it hides, so a copy of it carries them along.
	#withCollapsedMembers(block: Block): Array<Block>
	{
		const blocks = toValue(this.#blockDiagram.blocks) ?? [];
		const ids = withCollapsedMembersIncluded(blocks, [block.id]);
		if (ids.length === 1)
		{
			return [block];
		}

		const members = new Set(ids.slice(1));

		return [block, ...blocks.filter((candidate) => members.has(candidate.id))];
	}

	#connectionsWithin(blocks: Array<Block>): Array<Connection>
	{
		const ids = new Set(blocks.map(({ id }) => id));

		return (toValue(this.#blockDiagram.connections) ?? []).filter((connection) => {
			return ids.has(connection.sourceBlockId) && ids.has(connection.targetBlockId);
		});
	}

	// No hotkey and no caption plate for one: the item of the group selection has none either.
	getCtxMenuItemSaveToLibrary(block: Block): MenuItemOptions
	{
		return {
			id: 'saveToLibrary',
			html: getContextMenuItemHtml(
				this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_MENU_ITEM_SAVE'),
			),
			dataset: { testid: SAVE_TO_LIBRARY_TEST_ID },
			// A collapsed plate goes with the blocks it hides, its list naming only them, as in a copy.
			onclick: (): void => {
				const blocks = this.#withCollapsedMembers(block);
				this.#saveToLibrary(
					withCollapsedMembersRemapped(blocks, new Map()),
					blocks.length > 1 ? this.#connectionsWithin(blocks) : [],
				);
			},
		};
	}

	// Stays in the menu of a frame without content, disabled: an empty frame is a frame the author
	// has not filled yet, and a vanishing item would read as a command the frame never had.
	getCtxMenuItemArrangeFrameContent(
		block: Block,
		frameContentLayout: ?FrameContentLayoutCommand,
	): MenuItemOptions | null
	{
		if (!frameContentLayout || this.#diagramStore.isWriteLocked)
		{
			return null;
		}

		return {
			id: 'arrangeFrameContent',
			// No shortcut caption: the command needs the frame it was called on, and a shortcut
			// carries no such argument.
			text: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_FRAME_CONTEXT_MENU_ITEM_ARRANGE'),
			// Read when the menu opens, not when the frame renders: the items are a computed of every
			// frame, and the answer is a snapshot of the whole scheme.
			get disabled(): boolean
			{
				return !frameContentLayout.hasContent(block.id);
			},
			dataset: { testid: ARRANGE_FRAME_CONTENT_TEST_ID },
			// main.popup calls onclick of a disabled item too.
			onclick: (): void => {
				if (!frameContentLayout.hasContent(block.id))
				{
					return;
				}

				void frameContentLayout.run(block.id);
			},
		};
	}

	getCtxMenuItemEditFrameContent(blockId: BlockId): MenuItemOptions
	{
		const itemId = 'editFrameContent';

		return {
			id: itemId,
			// No shortcut caption: the action needs the frame it was called on, and a shortcut
			// carries no such argument.
			text: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_FRAME_ITEM_EDIT'),
			dataset: { testid: EDIT_FRAME_CONTENT_TEST_ID },
			onclick: (): void => {
				getCanvasFocusReturn()?.handoff('inline');
				this.#editFrameContent(blockId);
			},
		};
	}

	getCtxMenuItemRenameNodeTitle(blockId: BlockId): MenuItemOptions
	{
		return {
			id: 'renameNodeTitle',
			text: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_CONTEXT_MENU_FRAME_ITEM_RENAME'),
			dataset: { testid: RENAME_NODE_TITLE_TEST_ID },
			onclick: (): void => {
				getCanvasFocusReturn()?.handoff('inline');
				nodeTitleEditServices
					.get(blockId)
					.startEdit();
			},
		};
	}

	// No shortcut caption: the action needs the pool and the place inside it that it was called on,
	// and a shortcut carries neither.
	#getAddLaneMenuItem(pool: Block, options: AddLaneMenuItemOptions): MenuItemOptions
	{
		return {
			id: options.id,
			text: this.#loc.getMessage(options.messageId),
			dataset: { testid: options.testId },
			onclick: async (): Promise<void> => {
				const focusReturn = getCanvasFocusReturn() ?? beginCanvasFocusReturn({
					root: toValue(this.#blockDiagram.blockDiagramRef),
					blockId: pool.id,
					source: 'mouse-action',
				});
				await this.#poolLanes.insertLane(pool, options.insertIndex);
				focusReturn.complete();
			},
		};
	}

	// The item of the pool menu adds the lane last: the pool is the whole of what was clicked, and a
	// pool with no lanes at all gets its first one this way.
	getCtxMenuItemAddLane(pool: Block): MenuItemOptions
	{
		return this.#getAddLaneMenuItem(pool, {
			id: 'addLane',
			messageId: ADD_LANE_MESSAGE_ID,
			testId: ADD_LANE_TEST_ID,
			insertIndex: laneCount(pool),
		});
	}

	getCtxMenuItemAddLaneAbove(pool: Block, laneIndex: number): MenuItemOptions
	{
		return this.#getAddLaneMenuItem(pool, {
			id: 'addLaneAbove',
			messageId: ADD_LANE_ABOVE_MESSAGE_ID,
			testId: ADD_LANE_ABOVE_TEST_ID,
			insertIndex: laneIndex,
		});
	}

	getCtxMenuItemAddLaneBelow(pool: Block, laneIndex: number): MenuItemOptions
	{
		return this.#getAddLaneMenuItem(pool, {
			id: 'addLaneBelow',
			messageId: ADD_LANE_BELOW_MESSAGE_ID,
			testId: ADD_LANE_BELOW_TEST_ID,
			insertIndex: laneIndex + 1,
		});
	}

	/**
	 * A lane with no neighbour on that side gets the item disabled and with no handler at all: `disabled`
	 * in this menu only dims the item, it does not unbind the click. Whether the lanes can be read is
	 * asked when the item is chosen, by the write itself, not on every build of the menu.
	 */
	#getMoveLaneMenuItem(
		pool: Block,
		laneIndex: number,
		options: MoveLaneMenuItemOptions,
		onLaneMoved?: (laneId: string) => void,
	): MenuItemOptions
	{
		const item = {
			id: options.id,
			text: this.#loc.getMessage(options.messageId),
			dataset: { testid: options.testId },
		};
		if (options.toIndex < 0 || options.toIndex >= laneCount(pool))
		{
			return { ...item, disabled: true };
		}

		const laneId = pool.node.poolLanes[laneIndex].id;
		const shift = options.toIndex - laneIndex;

		return {
			...item,
			onclick: (): void => {
				// An undo or a reread draft may have moved the lane while the menu stood open: the item moves
				// it one place from where it stands now. A lane gone from the pool is refused by the write.
				const current = (toValue(this.#blockDiagram.blocks) ?? []).find((block) => block.id === pool.id);
				const currentIndex = (current?.node?.poolLanes ?? []).findIndex((lane) => lane.id === laneId);
				const from = currentIndex === -1 ? laneIndex : currentIndex;

				// The lanes are written before the first wait of the move, so the lane is already in its
				// new place when it is reported; the save goes on after that.
				void this.#poolLanes.moveLane(currentIndex === -1 ? pool : current, from, from + shift);
				onLaneMoved?.(laneId);
			},
		};
	}

	getCtxMenuItemMoveLaneUp(pool: Block, laneIndex: number, onLaneMoved?: (laneId: string) => void): MenuItemOptions
	{
		return this.#getMoveLaneMenuItem(pool, laneIndex, {
			id: 'moveLaneUp',
			messageId: MOVE_LANE_UP_MESSAGE_ID,
			testId: MOVE_LANE_UP_TEST_ID,
			toIndex: laneIndex - 1,
		}, onLaneMoved);
	}

	getCtxMenuItemMoveLaneDown(pool: Block, laneIndex: number, onLaneMoved?: (laneId: string) => void): MenuItemOptions
	{
		return this.#getMoveLaneMenuItem(pool, laneIndex, {
			id: 'moveLaneDown',
			messageId: MOVE_LANE_DOWN_MESSAGE_ID,
			testId: MOVE_LANE_DOWN_TEST_ID,
			toIndex: laneIndex + 1,
		}, onLaneMoved);
	}

	// No handler at all: `disabled` in this menu only dims the item, it does not unbind the click.
	getCtxMenuItemAddLaneLimit(): MenuItemOptions
	{
		return {
			id: 'addLaneLimit',
			text: this.#loc.getMessage(ADD_LANE_LIMIT_MESSAGE_ID, {
				'#COUNT#': String(MAX_POOL_LANES),
			}),
			disabled: true,
			dataset: { testid: ADD_LANE_LIMIT_TEST_ID },
		};
	}

	// Ports are written here for every way in - a drop on a virtual port, the plus of the aux column,
	// the last connection of an output leaving. The lock is checked at this single point, because a
	// materialized port reaches the graph before the setter of connections can refuse the connection
	// that asked for it, and the settings of the open node change along the way.
	addComplexBlockPort(block: Block, title: string): ?string
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return null;
		}

		// Asked before anything is written: the port the node already has is the answer of a repeated
		// materialization of the same slot, and a rule created ahead of that answer would stay behind
		// as a rule of no port.
		const existingBlockPort = block.ports.find((port) => port.title === title);
		if (existingBlockPort)
		{
			return existingBlockPort.id ?? null;
		}

		let portId = '';
		const isRelationPort = `${title[0]}${title[1]}` === COMPLEX_NODE_PORT_LABELS.relation;
		const portType = isRelationPort ? PORT_TYPES.inputRelation : PORT_TYPES.input;
		const isCurrentComplexBlock = this.isCurrentComplexBlock(block.id);
		if (isCurrentComplexBlock)
		{
			if (isRelationPort)
			{
				portId = this.#complexNodeSettingsStore.addRelation();
				if (portId === null)
				{
					return null;
				}

				this.#complexNodeSettingsStore.addRelationPort(portId, portType);
			}
			else
			{
				portId = this.#complexNodeSettingsStore.addRule();
				this.#complexNodeSettingsStore.addRulePort(portId, portType, title);
			}

			this.#complexNodeSettingsStore.markPortAsDraft(portId);
		}
		else
		{
			portId = generateNextInputPortId(
				block.ports.filter((port) => {
					return port.type === PORT_TYPES.inputRelation || port.type === PORT_TYPES.input;
				}),
			);
		}

		const port = {
			id: portId,
			title,
			type: portType,
			position: 'left',
			...(isCurrentComplexBlock ? { isDraft: true } : {}),
		};

		this.#diagramStore.setPorts(block.id, [
			...block.ports,
			port,
		]);

		if (portType === PORT_TYPES.input)
		{
			this.#createInputBaseSettings(block, portId);
		}

		this.#history.makeSnapshot();

		return portId;
	}

	// The block of the general settings joins the input in the very action that created it, before the
	// snapshot of that action, so one undo takes the input and the block back together. An open panel
	// leads the rules through its own store, a closed node carries them in its own activity - both
	// branches build the same construction with the same module.
	#createInputBaseSettings(block: Block, portId: PortId): void
	{
		if (this.isCurrentComplexBlock(block.id))
		{
			createInputBaseSettings(
				this.#complexNodeSettingsStore.nodeSettings?.rules ?? null,
				portId,
				block.activity,
			);

			return;
		}

		if (createInputBaseSettingsInActivity(block.activity, portId))
		{
			this.#diagramStore.updateBlockActivityField(block.id, block.activity);
		}
	}

	// Materializes a plain output E{N} dropped onto a placeholder. The "Output" construction is not
	// created: the port stays unbound to any rule until the user binds it in the settings panel.
	addComplexBlockOutputPort(block: Block, title: string): string
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return '';
		}

		const existingBlockPort = block.ports.find((port) => port.title === title);
		if (existingBlockPort)
		{
			return existingBlockPort.id;
		}

		// The ports the placeholder title was built from, so the id and the title come from one source:
		// while the settings of this node are loaded the store owns them, and an id counted off the block
		// alone would repeat one the store has already handed out. The loaded-settings predicate picks the
		// source, not the weaker one getComplexBlockPorts() draws the port column by: in the load window of
		// the panel the store still holds the ports of the node opened before this one.
		const isCurrentComplexBlock = this.isCurrentComplexBlock(block.id);
		const areSettingsLoaded = this.areSettingsLoadedForBlock(block.id);
		const complexBlockPorts = areSettingsLoaded
			? (this.#complexNodeSettingsStore.ports ?? block.ports)
			: block.ports;
		// The same source answers whether this output is already named: a port the store has handed out
		// keeps its id, and a fresh one would leave the store and the diagram naming one output twice.
		const existingSettingsPort = complexBlockPorts.find((port) => port.title === title);
		// The unsaved outputs of the panel lists hold their ids: the one with this caption is this output.
		const reservedPorts = areSettingsLoaded ? (this.#complexNodeSettingsStore.reservedOutputPorts ?? []) : [];
		const reservedPort = reservedPorts.find((reserved) => {
			return reserved.type === PORT_TYPES.output
				&& reserved.title === title
				&& !complexBlockPorts.some((port) => port.id === reserved.id)
			;
		});
		const portId = existingSettingsPort?.id ?? reservedPort?.id ?? generateNextOutputPortId([
			...complexBlockPorts.filter((port) => {
				return port.type === PORT_TYPES.output || port.type === PORT_TYPES.outputRelation;
			}),
			...reservedPorts,
		]);

		// A port written to the diagram alone is lost on the next saveSettings(): it overwrites the
		// diagram ports with the settings store content. The same predicate answers here: while the panel
		// loads, the store holds no ports of this node to write to, and fetchNodeSettings() rebuilds them
		// off the block with this port included.
		if (!existingSettingsPort && areSettingsLoaded)
		{
			this.#complexNodeSettingsStore.addRulePort(portId, PORT_TYPES.output, title);
			this.#complexNodeSettingsStore.markPortAsDraft(portId);
		}

		const port = {
			id: portId,
			title,
			type: PORT_TYPES.output,
			position: 'right',
			...(isCurrentComplexBlock && (!existingSettingsPort || existingSettingsPort.isDraft === true)
				? { isDraft: true }
				: {}
			),
		};

		this.#diagramStore.setPorts(block.id, this.#insertPortByTitleNumber(block.ports, port));

		this.#history.makeSnapshot();

		return portId;
	}

	// Mirrors addRulePort() of the settings store: a port goes where the number in its title asks for,
	// so the diagram keeps one order no matter whether the panel took part in the materialization.
	#insertPortByTitleNumber(ports: Array<Port>, newPort: Port): Array<Port>
	{
		const samePortTypePorts = ports.filter((port) => port.type === newPort.type);
		const newPortNumber = getPortTitleNumber(newPort.title);

		for (let i = samePortTypePorts.length - 1; i >= 0; i--)
		{
			if (getPortTitleNumber(samePortTypePorts[i].title) < newPortNumber)
			{
				const nextPorts = [...ports];
				nextPorts.splice(ports.indexOf(samePortTypePorts[i]) + 1, 0, newPort);

				return nextPorts;
			}
		}

		return [newPort, ...ports];
	}

	// Mirrors addComplexBlockOutputPort: an output a connection brought to life goes away with its last
	// connection while no rule of the node points at it. An output bound to a rule stays, and so does one
	// that still holds another connection.
	removeUnboundOutputPort(connection: Connection): void
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return;
		}

		// A graph replay (an external agent draft) reaches this rule as a series of addressed deletions:
		// the outputs it leaves behind belong to the replayed graph, not to a gesture of the user.
		if (!connection || toValue(this.#blockDiagram.isAnimate))
		{
			return;
		}

		const block = this.#diagramStore.blocks.find((item) => item.id === connection.sourceBlockId);
		if (block?.type !== BLOCK_TYPES.COMPLEX)
		{
			return;
		}

		const port = block.ports?.find((item) => item.id === connection.sourcePortId);
		if (port?.type !== PORT_TYPES.output || this.#hasPortConnections(block.id, port.id))
		{
			return;
		}

		// Both states answer here, unlike the mark and the alert of the panel: they redraw with the
		// draft, a deletion outlives it. An output the saved rules still point at therefore survives the
		// window in which the panel has its binding removed and not saved.
		const areSettingsLoaded = this.areSettingsLoadedForBlock(block.id);
		const isReachable = isOutputReachableInAnyState(port.id, {
			settingsRules: areSettingsLoaded ? (this.#complexNodeSettingsStore.nodeSettings?.rules ?? null) : null,
			activityProperties: block.activity?.Properties ?? null,
		});
		if (isReachable)
		{
			return;
		}

		if (areSettingsLoaded)
		{
			this.#complexNodeSettingsStore.deletePort(port.id);
		}

		// One action, one write: the panel store takes a port it holds off the canvas itself (see
		// syncPortDeletionWithDiagram), and a second write here would walk the whole model again for
		// nothing. Asked of the block rather than assumed, because the panel knows only the ports it
		// was loaded with: an output the diagram gained afterwards - a history revert replaces the
		// blocks wholesale - is in no list of the panel, and then this is the write that removes it.
		if (block.ports.some((item) => item.id === port.id))
		{
			this.#diagramStore.setPorts(block.id, block.ports.filter((item) => item.id !== port.id));
		}

		this.#history.makeSnapshot();
	}

	#hasPortConnections(blockId: BlockId, portId: PortId): boolean
	{
		return this.#diagramStore.connections.some((connection) => {
			return (connection.sourceBlockId === blockId && connection.sourcePortId === portId)
				|| (connection.targetBlockId === blockId && connection.targetPortId === portId);
		});
	}

	addAuxPort(block: Block, title: string): ?string
	{
		if (this.#diagramStore.isWriteLocked)
		{
			return null;
		}

		const existingPort = block.ports.find((port) => port.type === PORT_TYPES.aux && port.title === title);
		if (existingPort)
		{
			if (existingPort.isActive === false)
			{
				this.#diagramStore.setPorts(block.id, block.ports.map((port) => {
					return port.id === existingPort.id ? { ...port, isActive: true } : port;
				}));
				this.#history.makeSnapshot();
			}

			return existingPort.id;
		}

		const auxPorts = block.ports.filter((port) => port.type === PORT_TYPES.aux);
		const nextPortNumber = auxPorts.reduce(
			(acc, port) => {
				const num = parseInt(port.id.slice(1), 10);

				return Math.max(acc, Number.isNaN(num) ? 0 : num);
			},
			-1,
		) + 1;

		this.#diagramStore.setPorts(block.id, [
			...block.ports,
			{
				id: `a${nextPortNumber}`,
				title,
				type: PORT_TYPES.aux,
				position: 'bottom',
			},
		]);

		this.#history.makeSnapshot();

		return `a${nextPortNumber}`;
	}

	getComplexBlockPorts(block: Block): Array<Port>
	{
		return getLiveComplexPorts(block, this.#complexNodeSettingsStore);
	}

	getComplexBlockTitle(block: Block): string
	{
		const { id, node: { title } } = block;

		return this.#complexNodeSettingsStore.isCurrentBlock(id)
			? this.#complexNodeSettingsStore.nodeSettings?.title
			: title;
	}

	resetComplexBlockSettings(shouldHide: boolean = true): void
	{
		const { block: complexBlock, nodeSettings } = this.#complexNodeSettingsStore;

		if (complexBlock && nodeSettings)
		{
			this.#publishComplexSettingsDiscard();
		}

		if (shouldHide)
		{
			this.#complexNodeSettingsStore.toggleVisibility(false);
			this.#complexNodeSettingsStore.reset();
		}
		else if (complexBlock)
		{
			this.#complexNodeSettingsStore.setCurrentRule(null);
		}
	}

	#showConfirm(): Promise<boolean>
	{
		return new Promise((resolve) => {
			const messageBox = new MessageBox({
				message: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_UNSAVE_CONFIRM'),
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_UNSAVE_CONFIRM_OK'),
				cancelCaption: this.#loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_UNSAVE_CONFIRM_CANCEL'),
				onOk: () => {
					resolve(true);
					messageBox.close();
				},
				onCancel: () => {
					resolve(false);
					messageBox.close();
				},
			});
			messageBox.show();
		});
	}

	#closeTableSettings(): void
	{
		this.#dataViewDefinitionStore.close();
	}

	async #shouldSwitchToBlock(): Promise<boolean>
	{
		const { block: complexBlock } = this.#complexNodeSettingsStore;
		if (!complexBlock)
		{
			return true;
		}

		const areComplexNodeSettingsDirty = this.#areComplexNodeSettingsDirty(complexBlock);
		if (!areComplexNodeSettingsDirty)
		{
			this.resetComplexBlockSettings(false);
			this.#closeTableSettings();

			return true;
		}

		const session = this.#complexNodeSettingsStore.capturePanelSession();
		const shouldStay = await this.#showConfirm();
		if (!this.#complexNodeSettingsStore.isPanelCurrent(session))
		{
			return false;
		}

		if (!shouldStay)
		{
			this.resetComplexBlockSettings(false);
			this.#closeTableSettings();
		}

		return !shouldStay;
	}

	syncSettingsWithDiagram(): void
	{
		const complexBlockId = this.#complexNodeSettingsStore.isShown
			? this.#complexNodeSettingsStore.block?.id
			: null;
		const currentId = complexBlockId || this.#commonNodeSettingsStore.block?.id;
		if (!currentId)
		{
			return;
		}

		// The node of the complex panel is looked for where the panel found it: a save in flight keeps the
		// panel open over a template block the person has already left.
		const graphBlocks = complexBlockId
			? this.#diagramStore.graphBlocksOf(this.#complexNodeSettingsStore.blockDefinitionId)
			: this.#diagramStore.scopeBlocks
		;
		const block = graphBlocks.find((item) => item.id === currentId);

		if (!block)
		{
			this.hideAllSettings({ shouldDiscardComplexSettings: true });
			if (complexBlockId)
			{
				this.#complexNodeSettingsStore.toggleVisibility(false);
				this.#complexNodeSettingsStore.reset();
			}

			return;
		}

		if (complexBlockId)
		{
			this.#complexNodeSettingsStore.followMovedNode(block);
		}

		// The loaded-settings predicate, not the weaker "panel is shown": in the load window of another
		// node the rules already describe THAT node while the ports still belong to this one, and rules
		// that answer for someone else report every output here as unbound.
		if (complexBlockId && this.areSettingsLoadedForBlock(complexBlockId))
		{
			this.#syncSettingsOutputPortsWithBlock(block);
		}
	}

	// History snapshots the diagram alone, so undoing a materialized or a removed output leaves the open
	// settings panel holding the other version of the port list. For an output no rule points at, the
	// diagram is the source of truth: a port a connection still leaves through has to exist, and one the
	// diagram no longer has is gone. An output bound to a rule is left alone - it legitimately lives in
	// the settings store until saveSettings() writes it to the diagram.
	#syncSettingsOutputPortsWithBlock(block: Block): void
	{
		const settingsPorts = this.#complexNodeSettingsStore.ports;
		if (!Array.isArray(settingsPorts))
		{
			return;
		}

		const blockOutputPorts = (block.ports ?? []).filter((port) => port.type === PORT_TYPES.output);
		const blockOutputPortIds = new Set(blockOutputPorts.map((port) => port.id));
		// An output "+" has made is the panel's own until the diagram gets it; once there, an undo that
		// takes it off the diagram takes it off the panel as well.
		this.#complexNodeSettingsStore.forgetLocalDraftOutputPorts([...blockOutputPortIds]);
		const settingsOutputPortIds = new Set(
			settingsPorts
				.filter((port) => port.type === PORT_TYPES.output)
				.map((port) => port.id),
		);
		// The outputs of the settings store the diagram no longer has. Their reachability is answered by
		// one pass over the source for the whole list, not by a pass per port.
		const missingSettingsOutputPorts = settingsPorts.filter((port) => {
			return port.type === PORT_TYPES.output
				&& !blockOutputPortIds.has(port.id)
				&& !this.#complexNodeSettingsStore.isLocalDraftOutputPort(port.id)
			;
		});
		// The rules of the panel are the only source here: the caller runs this method only for a block
		// whose settings are loaded, so the rules map is there and it describes this very block.
		const unreachablePortIds = new Set(getUnreachableOutputPortIds(
			missingSettingsOutputPorts.map((port) => port.id),
			{ settingsRules: this.#complexNodeSettingsStore.nodeSettings?.rules ?? null },
		));

		missingSettingsOutputPorts
			.filter((port) => unreachablePortIds.has(port.id))
			.forEach((port) => {
				this.#complexNodeSettingsStore.deletePort(port.id);
			});

		blockOutputPorts
			.filter((port) => {
				return !settingsOutputPortIds.has(port.id) && this.#hasPortConnections(block.id, port.id);
			})
			.forEach((port) => {
				this.#complexNodeSettingsStore.addRulePort(port.id, PORT_TYPES.output, port.title);
			});
	}

	handleMouseUp(event: MouseEvent, block: Block, options: { showSettings?: boolean } = {}): void
	{
		if (event.button !== 0)
		{
			return;
		}

		// Only the release of a press made on this very node is its click or its drag. A gesture begun
		// elsewhere (a frame selection, a new connection, a press on a control that keeps the press to
		// itself) only ends over the node, and the node has nothing to answer it with.
		if (event !== this.#pressRelease)
		{
			return;
		}

		// A click is told from a drag the way the editor has always told them apart: by the distance
		// between the press and the release. The highlight rides on that same verdict instead of
		// growing a second one of its own.
		const delta = Math.hypot(event.clientX - this.#clickStartX, event.clientY - this.#clickStartY);
		const isDrag = delta > DRAG_THRESHOLD;

		// A click puts the agent highlight out whatever the handler does next: neither a group
		// selection, nor an already open settings panel, nor the selection modifier makes the node
		// any less clicked.
		if (!isDrag)
		{
			this.#agentHighlightStore.dismiss(block.id);
		}

		// A press with the selection modifier collects the selection by hand and is no click on the
		// node: a node just taken out of the selection must not come back into it with its settings
		// open. The verdict belongs to the press, so a modifier let go before the button changes
		// nothing.
		if (this.#isSelectionModifierPress)
		{
			this.#isSelectionModifierPress = false;

			return;
		}

		const isGroupSelected = this.#highlightedBlocks.highlitedBlockIds.value.length > 1;
		if (isGroupSelected)
		{
			return;
		}

		if (isDrag && !this.isAnySettingsOpen())
		{
			this.#scheduleSelectionClear(block.id);

			return;
		}

		if (this.isCurrentBlock(block.id))
		{
			return;
		}

		this.#highlightedBlocks.clear();
		this.#highlightedBlocks.add(block.id);
		if (options.showSettings !== false)
		{
			this.showNodeSettings(block);
		}
	}

	handleMouseDown(event: MouseEvent): void
	{
		if (event.button !== 0)
		{
			return;
		}

		this.#cancelSelectionClear();
		this.#clickStartX = event.clientX;
		this.#clickStartY = event.clientY;
		this.#isSelectionModifierPress = isSelectionModifier(event);
		this.#watchPressRelease();
	}

	// The release is caught on the capture phase of the window: it is reached before any handler of the
	// release and whatever stops the release on its way up, so a press never outlives its own release.
	#watchPressRelease(): void
	{
		if (this.#onPressRelease)
		{
			return;
		}

		this.#onPressRelease = (event: MouseEvent): void => {
			if (event.button !== 0)
			{
				return;
			}

			this.#unwatchPressRelease();
			this.#pressRelease = event;
		};
		Event.bind(window, 'mouseup', this.#onPressRelease, true);
	}

	#unwatchPressRelease(): void
	{
		if (!this.#onPressRelease)
		{
			return;
		}

		Event.unbind(window, 'mouseup', this.#onPressRelease, true);
		this.#onPressRelease = null;
	}

	#scheduleSelectionClear(blockId: BlockId): void
	{
		this.#cancelSelectionClear();
		// A microtask can run before the document-level mouseup listener commits the drag.
		this.#clearSelectionTimeout = setTimeout(() => {
			this.#clearSelectionTimeout = null;
			const selectedIds = this.#highlightedBlocks.highlitedBlockIds.value;

			if (selectedIds.length === 1 && selectedIds[0] === blockId)
			{
				this.#highlightedBlocks.clear();
			}
		}, 0);
	}

	#cancelSelectionClear(): void
	{
		if (this.#clearSelectionTimeout === null)
		{
			return;
		}

		clearTimeout(this.#clearSelectionTimeout);
		this.#clearSelectionTimeout = null;
	}

	isAnySettingsOpen(): boolean
	{
		return this.#commonNodeSettingsStore.isVisible || this.#complexNodeSettingsStore.isShown;
	}
}
