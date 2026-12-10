import { Event, Text } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { AutoLauncher } from 'ui.auto-launch';
import {
	ZoomBar,
	getBlockCenter,
	HistoryBar,
	isKeyboardBusyByOverlay,
	useHistory,
	useAnimationQueue,
	useBlockDiagram,
	useCanvas,
	useCanvasFocus,
	useKeyboardShortcuts,
	normalizeCombo,
	ANIMATED_TYPES,
	KEY_TOKEN,
	type InputState,
} from 'bizprocdesigner.block-diagram';
import 'ui.design-tokens';
import 'ui.icon-set.outline';
import {
	BitrixVue,
	computed,
	getCurrentInstance,
	markRaw,
	nextTick,
	onScopeDispose,
	provide,
	ref,
	toValue,
	watch,
	getCurrentScope,
	type Ref,
} from 'ui.vue3';
import { mapState, mapWritableState } from 'ui.vue3.pinia';
import { UI } from 'ui.notification';

import { PULL } from 'pull.client';

import { FeatureCode } from 'bizprocdesigner.feature';

import { AI_AGENT_TOAST_TYPES, AI_AGENT_MESSAGE_KEYS } from './entities/ai-assistant';
import { initAiUpdatePull } from './entities/ai-assistant/api/pull';
import { makeAnimationQueue } from './entities/ai-assistant/util/animation';
import { resolveAgentDraftApply } from './entities/ai-assistant/util/resolve-draft-apply';
import { createSettingsTour } from './entities/ai-assistant/util/settings-tour';
import * as TabHighlight from './entities/ai-assistant/util/tab-highlight';
import {
	AppSkeleton,
	useAppStore,
	CATALOG_WIDTH_COLLAPSED,
	CATALOG_WIDTH_EXPANDED,
	DATA_INSPECTOR_PANEL_WIDTH,
	DEBUG_BAR_TOOLBAR_OFFSET,
	PANEL_EDGE_GAP,
	SETTINGS_PANEL_WIDTH,
	TOOLBAR_ROW_HEIGHT,
} from './entities/app';
import {
	diagramStore,
	BLOCK_SLOT_NAMES,
	BLOCK_TOAST_TYPES,
	BUSY_ENTRY_REASONS,
	CONNECTION_SLOT_NAMES,
	ConnectionAux,
	ConnectionInout,
	detachHistorySnapshot,
	FRAME_BG_COLORS,
	ICON_BG_COLORS,
	toTemplateLockOwner,
	type BlockId,
} from './entities/blocks';
import { provideFrameOwnership } from './entities/blocks/composables/use-frame-ownership';
import {
	useCatalogStore,
	prepareNewBlock,
	DRAG_ITEM_SLOT_NAMES,
	type CatalogMenuItem,
} from './entities/catalog';
import { EDITOR_ACTION_ID, useHotkeysStore } from './entities/hotkeys';
import { registerBrowserOverrideGuard } from './entities/hotkeys/model/browser-override-guard';
import { useNodeSettingsStore } from './entities/node-settings/stores/node-settings-store';
import {
	createConnectionIndex,
	resolveConnectionMidpoint,
	resolveMarkerPosition,
	useNotesStore,
	type NoteAnchor,
	type NoteConnectionIndex,
	type NotePoint,
	type NoteSchemaRect,
	type NotesSchema,
} from './entities/notes';
import { initTemplateNotesPull } from './entities/notes/api/pull';
import { ConnectAgentOnboarding } from './entities/onboarding';
import { useHistoryDefinitions } from './entities/template-blocks/lib/history-definitions.ts';
import { useTestRunStore } from './entities/test-run';
import { ToastWarning, ToastAgentNotice, ToastColorScheme } from './entities/toast';
import { highlightAgentChanges, initAgentHighlight } from './features/ai-assistant';
import { RequestPublicationButton } from './features/blocks/ui/request-publication-button/request-publication-button.ts';
import { CanvasSearchBar } from './features/canvas-search';
import { useDataViewDefinitionStore } from './features/data-view-editor';
import { initDataViewEditorConnector } from './features/data-view-editor/connector';
import { DataViewEditorWindow } from './features/data-view-editor/ui/editor-window';
import { initProcessDataConnector } from './features/process-data/connector';
import { RunPicker } from './features/run-diagnostics';
import { initTemplateBlocksConnector } from './features/template-blocks/connector.ts';
import { FragmentLibraryWindow, SaveFragmentDialog } from './features/fragment-library';
import { DiagramA11yTexts, useDiagramA11yStore, useProcessNavigation } from './features/diagram-a11y';
import { useActivePoolLane, resolveCanvasEscape } from './features/pool-lanes';
import { getDiagramHistoryIdentity } from './shared/utils/diagram-history-identity.js';
import { DiagramLayoutButton } from './features/diagram-layout';
import { HandToolButton, useHandToolMode } from './features/hand-tool';
import { NoteComposer, NoteThread, NotesModeButton, type NoteDraft } from './features/notes';
import { focusNote } from './features/notes/lib/focus-note';
import {
	canRestoreTestRun,
	createNodeSettingsSession,
	NODE_SETTINGS_SESSION_KEY,
	TestRunDialog,
	useTestRunWatch,
} from './features/test-run';
import { EDITOR_REGION_ID, registerRegion, unregisterRegion } from './shared/a11y';
import { useFeature, useLoc } from './shared/composables';
import { BACKDROP_BLOCK_TYPES, FRAGMENT_LIBRARY_EVENTS, SHARED_TOAST_TYPES } from './shared/constants';
import { useToastStore } from './shared/stores';
import { ConnectAgentButton } from './shared/ui/connect-agent-button/connect-agent-button';
import { DebugButton } from './shared/ui/debug-button';
import { updateIdUrl, handleResponseError, isTemplateId } from './shared/utils';
import { AppLayout, AppHeader } from './widgets/app';
import { BlockComment } from './widgets/blocks/ui/block-comment/block-comment';
import {
	BlockDiagram,
	BlockSimple,
	BlockTrigger,
	BlockComplex,
	BlockTool,
	BlockFrame,
	BlockPool,
	BlockOperator,
	BlockService,
	DiagramMenu,
	AutosaveStatus,
	TemplateName,
	PublishDropdownButton,
	ToastErrorBlockNavigationButton,
	ToastFragmentReviewButton,
} from './widgets/blocks';
import { BlockMediator } from './widgets/blocks/lib';
import { ContractWindowHost, ScopeBar } from './features/template-blocks/index.ts';
import { BlockTemplateUsage } from './widgets/blocks/ui/block-template-usage/block-template-usage.ts';
import { RestoreUndoBar } from './widgets/blocks/ui/restore-undo-bar/restore-undo-bar';
import { TemplateBusyBar } from './widgets/blocks/ui/template-busy-bar/template-busy-bar';
import { VersionViewBar } from './widgets/blocks/ui/version-view-bar/version-view-bar';
import { ViewModeBar } from './widgets/blocks/ui/view-mode-bar/view-mode-bar';
import { Catalog } from './widgets/catalog';
import { CommonNodeSettings } from './widgets/common-node-settings';
import { DebugBar } from './widgets/debug-bar';
import { NodeDataInspector, ToggleInspectorControl } from './widgets/node-data-inspector';
import { NodeSettings as ComplexNodeSettings } from './widgets/node-settings';
import { NodeSettingsHeader } from './widgets/node-settings-header';
import { VersionDiffList } from './widgets/node-settings-header/ui/version-diff-list';
import { NotesLayer } from './widgets/notes';
import { TemplateNotFoundState } from './widgets/template-not-found-state/template-not-found-state';
import { ToastWidget } from './widgets/toast';

import { useNodeDataInspectorStore } from './shared/stores/node-data-inspector-store';

import './design-tokens.css';

// Tells the former owner of a lease that it stopped being the editor of the template. Only an explicit
// release gets here: an expired lease is taken over silently and the tab learns of it from the refusal
// of its first write.
const TEMPLATE_LOCK_LOST_PULL_COMMAND = 'bizprocdesigner_template_lock_lost';

const EDITOR_MODE_VIEW = 'view';

function initTemplateLockLostPull(): void
{
	PULL.subscribe({
		moduleId: 'bizprocdesigner',
		command: TEMPLATE_LOCK_LOST_PULL_COMMAND,
		callback: ({ templateId, owner }: { templateId: number, owner: ?Object }): void => {
			const store = diagramStore();

			// The event addresses the user and not the tab, so it reaches every tab they have open:
			// without the check a lease lost on one template would close the editor of another.
			if (templateId !== store.templateId)
			{
				return;
			}

			// Nobody holds the template once its owner has released it: an absent owner is the ordinary
			// shape of the event and not a refusal to show. Whether somebody has taken the template over
			// in the meantime changes nothing for this tab: its lease was released for it either way.
			store.enterBusy(owner ? toTemplateLockOwner(owner) : null, BUSY_ENTRY_REASONS.LEASE_TAKEN_AWAY);
			if (owner === null)
			{
				// Nobody holds the template any more, so there is nothing here to wait for a press about:
				// the session reads the schema again and goes back to work over it. The event is sent the
				// moment the lease is released and a takeover takes the template in a second request, so
				// the schema that arrives can well name the person who took it — and name them with their
				// photo, which no answer about a lease carries.
				void store.returnToWorkOnFreeTemplate();
			}
		},
	});
}

function isExternalAiAgentAllowed(): boolean
{
	const { isFeatureAvailable, isFeatureLocked } = useFeature();

	return !diagramStore().isViewMode
		&& isFeatureAvailable(FeatureCode.externalAiAgent)
		&& !isFeatureLocked(FeatureCode.externalAiAgent)
	;
}

async function restoreTestRun(): Promise<void>
{
	if (!canRestoreTestRun())
	{
		return;
	}

	await useTestRunStore().loadStatus();
}

// The code of the feature is the one the server declares: a spelling of its own on the client would
// only ever keep the notes off.
function areTemplateNotesAvailable(): boolean
{
	const { isFeatureAvailable } = useFeature();

	return !diagramStore().isViewMode && isFeatureAvailable('templateNotes');
}

/**
 * The element `bizprocdesigner.block-diagram` listens for the gestures of its canvas on. The capture above covers
 * it whole, so a gesture that belongs to the canvas is handed to that element itself: the moving and
 * the scaling of the schema stay the doing of the canvas and are not written a second time here.
 */
const CANVAS_TRANSFORM_SELECTOR = '.ui-block-diagram-canvas-transform';

/**
 * Whether a gesture over the capture belongs to the canvas below rather than to the notes. The left
 * button is what puts a note, so it stays with the mode; every other button and the wheel move and
 * scale the schema and have to reach the canvas with the mode on all the same. A move is only of
 * interest while a button is held - that is the whole of a drag, and a bare hover has nothing to
 * hand over.
 */
export function isNotesCanvasGesture(event: MouseEvent): boolean
{
	if (event.type === 'wheel')
	{
		return true;
	}

	if (event.type === 'mousedown')
	{
		return event.button !== 0;
	}

	return event.type === 'mousemove' && event.buttons !== 0;
}

/**
 * The same gesture as an event of its own: an event being dispatched cannot be dispatched again, so
 * the canvas is given a copy of it.
 */
function copyCanvasGesture(event: MouseEvent): MouseEvent
{
	if (event.type !== 'wheel')
	{
		return new MouseEvent(event.type, event);
	}

	const copy = new WheelEvent(event.type, event);

	// The canvas tells a trackpad from a wheel by this legacy field, and not every engine carries it
	// through the init of a copy: rebuilt from deltaY, every mouse would be read as a trackpad.
	Object.defineProperty(copy, 'wheelDeltaY', { value: event.wheelDeltaY });

	return copy;
}

// How near the midpoint of a link a click counts as a click on the link, in canvas units.
const NOTE_CONNECTION_HIT_RADIUS = 24;

// Enter puts a draft where the pointer would have put it. Written out as a string because the tokens
// of the canvas name Escape and the space bar alone: the input state builds the rest from the event.
const NOTE_PLACEMENT_KEY = 'enter';

const NOTE_ZERO_OFFSET = Object.freeze({ x: 0, y: 0 });

// ERR-009. The discussion the link led to is over: the template is open, and that is all there is to say.
const NOTE_UNAVAILABLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_UNAVAILABLE';

function containsPoint(rect: NoteSchemaRect, point: NotePoint): boolean
{
	return point.x >= rect.x
		&& point.x <= rect.x + rect.width
		&& point.y >= rect.y
		&& point.y <= rect.y + rect.height
	;
}

/**
 * The node the click landed on. The smallest of the rects covering the point wins: a node drawn
 * over a frame is what the click is meant for, and the frame under it is not.
 */
function findNodeIdAt(schema: NotesSchema, point: NotePoint): string | null
{
	let nodeId = null;
	let smallestArea = Number.POSITIVE_INFINITY;

	for (const [blockId, rect] of Object.entries(schema.nodeRects))
	{
		const area = rect.width * rect.height;

		if (containsPoint(rect, point) && area < smallestArea)
		{
			smallestArea = area;
			nodeId = blockId;
		}
	}

	return nodeId;
}

/**
 * The point of the canvas an anchor pins a note to, taken from ALG-02 itself: a note sitting right
 * on its anchor resolves to exactly that point, so the utility that draws a marker is also what
 * says where the offset of a new note is counted from.
 */
function anchorPointOf(anchor: NoteAnchor, schema: NotesSchema, fallback: NotePoint): NotePoint
{
	return resolveMarkerPosition({ anchor, offset: NOTE_ZERO_OFFSET, position: fallback }, schema);
}

/**
 * The link the click landed on. A note is pinned to a link by its midpoint (ALG-02), so a click is
 * read the same way: near the point where a marker of that link would sit. The midpoint of a link is
 * taken straight from its own ends - a link whose ends the canvas has not measured has no midpoint
 * and is no hit.
 */
function findConnectionAnchorAt(schema: NotesSchema, point: NotePoint): NoteAnchor | null
{
	for (const connection of schema.connections)
	{
		const midpoint = resolveConnectionMidpoint(schema, connection);

		if (midpoint === null)
		{
			continue;
		}

		if (Math.hypot(midpoint.x - point.x, midpoint.y - point.y) <= NOTE_CONNECTION_HIT_RADIUS)
		{
			return {
				type: 'connection',
				sourceBlockId: connection.sourceBlockId,
				sourcePortId: connection.sourcePortId,
				targetBlockId: connection.targetBlockId,
				targetPortId: connection.targetPortId,
			};
		}
	}

	return null;
}

/**
 * ALG-02 read backwards: the note takes the anchor of whatever the click landed on, and `offset` is
 * its shift from that anchor - the shift is what makes the marker travel with a node that moves.
 * `position` is the absolute point of the canvas and is only read once the anchor is gone, so the
 * two are written apart and neither stands in for the other.
 */
function noteDraftAt(templateId: number, schema: NotesSchema, point: NotePoint): NoteDraft
{
	const nodeId = findNodeIdAt(schema, point);
	const anchor = nodeId === null
		? (findConnectionAnchorAt(schema, point) ?? { type: 'free' })
		: { type: 'node', nodeId }
	;
	const anchorPoint = anchorPointOf(anchor, schema, point);

	return {
		templateId,
		anchor,
		offset: {
			x: Math.round(point.x - anchorPoint.x),
			y: Math.round(point.y - anchorPoint.y),
		},
		position: point,
	};
}

type NotesExitComposer = {
	requestClose: () => Promise<boolean>,
};

export type NotesExitForHandOptions = {
	isNotesMode: Ref<boolean>,
	noteDraft: Ref<NoteDraft | null>,
	resolveComposer: () => NotesExitComposer | null,
};

/**
 * The way out of the notes mode the hand mode takes on its way in. The draft answers for its text: a
 * refusal to give it up keeps the notes mode, and the hand stays off.
 *
 * A question the draft has already put up - the one its own Escape asked - is not asked a second time:
 * the draft itself refuses while it waits for that answer. Other layers above the canvas - the hint of
 * the hand button shown on hover among them - ask nothing about the draft and do not hold the way out.
 */
export function createNotesExitForHand(options: NotesExitForHandOptions): () => Promise<boolean>
{
	const { isNotesMode, noteDraft, resolveComposer } = options;

	return async (): Promise<boolean> => {
		const composer = resolveComposer();
		const hasDraft = isNotesMode.value && noteDraft.value !== null && composer !== null;
		if (hasDraft && !(await composer.requestClose()))
		{
			return false;
		}

		isNotesMode.value = false;

		return true;
	};
}

export type UseNotesModeKeyboard = {
	isNotesMode: Ref<boolean>,
	toggleNotesModeFromKeyboard: () => void,
};

/**
 * The Escape the exclusive claim of the mode releases on purpose - a thread or a draft open over
 * it - and that neither root stops either, because the focus stands outside both. Before the move
 * to the shared stack a document-level listener closed the mode on every Escape regardless of
 * focus, anywhere on the page; this background subscription restores exactly that reach for the
 * gap the exclusive claim leaves open, subscribed the same bubbling way `useCanvasEscapeFallback()`
 * of the canvas is - unlike that one, though, it carries no work-area check of its own, because the
 * behaviour it restores never had one either. While the mode stands alone the exclusive claim
 * answers first and stops the key from ever reaching here, so the two never fire on the same press.
 */
function useNotesModeEscapeFallback(
	inputState: InputState,
	isNotesMode: Ref<boolean>,
	leaveNotesMode: () => void,
	isEscapeTakenByPool: () => boolean,
): () => void
{
	function handleUnclaimedEscape(event: KeyboardEvent): void
	{
		if (event.repeat === true || !isNotesMode.value || isEscapeTakenByPool())
		{
			return;
		}

		leaveNotesMode();
	}

	return inputState.on(KEY_TOKEN.ESCAPE, handleUnclaimedEscape, { preventDefault: false });
}

/**
 * The mode of the notes as the keyboard works it: Escape, Enter and the shortcut of the editor.
 *
 * Escape comes through the exclusive stack of the canvas, and the claim on it is held only while the
 * mode has nothing of its own open over it: the thread of a note and the form of a draft stop the
 * key on their own roots, and a claim taken over them would spend one press on leaving the mode
 * instead of closing what the user is looking at.
 *
 * Enter is held on the same condition and puts a draft where a click of the mouse puts one: without
 * it a note could only be started by a pointer. The place of it is worked out by the caller - the
 * editor is what knows the schema - and this composable only says when the key belongs to the mode.
 *
 * The claim is kept in step with the state synchronously: leaving the mode asks that same stack
 * whether the canvas may take the focus back, and a claim of this very mode still lying on it would
 * answer "no" to its own question.
 */
export function useNotesModeKeyboard(
	noteDraft: Ref<NoteDraft | null>,
	placeNoteDraft: (() => void) | null = null,
	canvasEscape: ?Object = null,
): UseNotesModeKeyboard
{
	const { inputState, blockDiagramRef } = useBlockDiagram();
	const { returnFocusToCanvas } = useCanvasFocus();
	const notesStore = useNotesStore();

	// The mode itself: the button drives it through `v-model`, a click on the schema reads it, and
	// the keyboard below is the only thing that both reads and writes it.
	const isNotesMode = ref(false);
	let releaseEscapeClaim = null;
	let releasePlacementSubscription = null;
	let releasePoolClaim = null;
	const hasActivePool = (): boolean => canvasEscape?.hasActivePool() === true;
	// The pool takes Escape only where its own claim answers the key - on the root of the canvas.
	// Anywhere else the background channel leaves the mode: the exclusive claim of the mode stays off
	// while a pool is selected, so a field and the search, which the background channel never hears,
	// keep their Escape.
	const isEscapeTakenByPool = (): boolean => hasActivePool()
		&& toValue(blockDiagramRef) !== null
		&& document.activeElement === toValue(blockDiagramRef)
	;

	// The claim is taken while the mode stands alone, and a popup raised after that does not drop it:
	// the state of the layers above the canvas is nothing the mode watches. So the way out asks the
	// same question the claim was taken on - one press must not close the popup and leave the mode too.
	function leaveNotesMode(): void
	{
		if (isKeyboardBusyByOverlay())
		{
			return;
		}

		isNotesMode.value = false;
		returnFocusToCanvas();
	}

	const releaseEscapeFallback = useNotesModeEscapeFallback(
		inputState,
		isNotesMode,
		leaveNotesMode,
		isEscapeTakenByPool,
	);

	function syncPoolClaim(): void
	{
		const root = toValue(blockDiagramRef);
		const onRoot = root !== null && document.activeElement === root;
		// A draft holds Escape on its own form only: on the root the lane and the pool still come first.
		// A popup is asked at the press, not here: a closing one gives the focus back to the root while
		// it is still shown, and nothing tells the claim when it is gone.
		const canClaim = hasActivePool() && onRoot && notesStore.openedNoteId === null;
		if (canClaim && releasePoolClaim === null)
		{
			releasePoolClaim = inputState.onExclusive(KEY_TOKEN.ESCAPE, (event: KeyboardEvent): void => {
				const initial = {
					lane: canvasEscape.activePoolLane.selectedLaneId.value !== null,
					pool: hasActivePool(),
					notesMode: isNotesMode.value,
					root: document.activeElement === toValue(blockDiagramRef),
					owner: isKeyboardBusyByOverlay(),
				};
				const action = resolveCanvasEscape(initial);
				if (event.repeat === true || action === 'owner')
				{
					return;
				}

				if (action === 'lane')
				{
					canvasEscape.activePoolLane.clear();
				}
				else if (action === 'pool')
				{
					canvasEscape.clearActivePool();
				}
			}, {
				// While the hand mode is on the press goes down to the canvas, which leaves the mode first,
				// as it does for any other node: the pool is cleared by the next press.
				when: (): boolean => hasActivePool()
					&& document.activeElement === toValue(blockDiagramRef)
					&& notesStore.openedNoteId === null
					&& canvasEscape.isHandMode?.() !== true
					&& !isKeyboardBusyByOverlay(),
			});
		}
		else if (!canClaim && releasePoolClaim !== null)
		{
			releasePoolClaim();
			releasePoolClaim = null;
		}
	}

	/**
	 * AC-007 from the keyboard (WCAG 2.1.1). The draft is put only while the focus stands on the root
	 * of the canvas: a control holding it answers Enter itself, and one press would then do two
	 * things at once. Space is left alone - the canvas pans while it is held down.
	 */
	function handlePlacementKey(): void
	{
		if (isKeyboardBusyByOverlay() || document.activeElement !== toValue(blockDiagramRef))
		{
			return;
		}

		placeNoteDraft?.();
	}

	function syncModeClaims(): void
	{
		const isModeAloneOnScreen = isNotesMode.value
			&& notesStore.openedNoteId === null
			&& noteDraft.value === null
			&& !isKeyboardBusyByOverlay()
		;

		if (isModeAloneOnScreen)
		{
			// A selected pool takes only Escape away from the mode: the first press clears the lane and
			// the pool. Enter still puts a draft while the focus stands on the root.
			if (hasActivePool())
			{
				releaseEscapeClaim?.();
				releaseEscapeClaim = null;
			}
			else if (releaseEscapeClaim === null)
			{
				releaseEscapeClaim = inputState.onExclusive(KEY_TOKEN.ESCAPE, leaveNotesMode);
			}

			// Not an exclusive claim: that channel takes the key away from everything above the canvas,
			// and Enter belongs to whatever holds the focus at the moment - a menu, a button, a field.
			// The subscription of the mode answers the presses those leave alone.
			if (releasePlacementSubscription === null && placeNoteDraft !== null)
			{
				releasePlacementSubscription = inputState.on(
					NOTE_PLACEMENT_KEY,
					handlePlacementKey,
					{ preventDefault: false },
				);
			}

			return;
		}

		releaseEscapeClaim?.();
		releaseEscapeClaim = null;
		releasePlacementSubscription?.();
		releasePlacementSubscription = null;
	}

	function syncEscapeClaims(): void
	{
		syncModeClaims();
		syncPoolClaim();
	}

	// The same refusal NotesModeButton computes as `isDisabled`, read here off the stores directly:
	// the shortcut sets `isNotesMode` on its own, so nothing stops it from turning the mode on where
	// the button would already be disabled.
	function isNotesModeRefused(): boolean
	{
		return diagramStore().isWriteLocked
			|| notesStore.isAccessLost
			|| !isTemplateId(diagramStore().templateId)
			|| notesStore.isNoteLimitReached
		;
	}

	function toggleNotesModeFromKeyboard(): void
	{
		if (!areTemplateNotesAvailable() || isNotesModeRefused())
		{
			return;
		}

		// The way out is the way out, whichever of the two leads there: the shortcut leaves the mode
		// exactly as Escape does, the canvas included. The way in moves no focus - the user is
		// already where they meant to click.
		if (isNotesMode.value)
		{
			leaveNotesMode();

			return;
		}

		isNotesMode.value = true;
	}

	watch(
		[isNotesMode, noteDraft, (): number | null => notesStore.openedNoteId],
		syncEscapeClaims,
		{ flush: 'sync' },
	);
	if (canvasEscape !== null)
	{
		watch(
			[canvasEscape.activeBlockId, canvasEscape.activePoolLane.selectedLaneId, blockDiagramRef],
			syncEscapeClaims,
			{ flush: 'sync' },
		);
		const onFocus = (): void => syncEscapeClaims();
		Event.bind(document, 'focusin', onFocus);
		onScopeDispose(() => Event.unbind(document, 'focusin', onFocus));
	}

	onScopeDispose(() => {
		releaseEscapeClaim?.();
		releaseEscapeClaim = null;
		releasePlacementSubscription?.();
		releasePlacementSubscription = null;
		releaseEscapeFallback?.();
		releasePoolClaim?.();
		releasePoolClaim = null;
	});

	return { isNotesMode, toggleNotesModeFromKeyboard };
}

// @vue/component
function captureInitialEditorProps(props: Object): Object
{
	return {
		initMode: props.initMode,
		initCanPublish: props.initCanPublish,
		initCopilotOptions: props.initCopilotOptions,
		initHotkeys: props.initHotkeys,
	};
}

export const Chart = {
	components: {
		AppLayout,
		AppHeader,
		AppSkeleton,
		ConnectAgentButton,
		BlockDiagram,
		BlockSimple,
		BlockTrigger,
		BlockComplex,
		BlockTemplateUsage,
		ScopeBar,
		BlockTool,
		BlockFrame,
		BlockComment,
		BlockPool,
		BlockOperator,
		BlockService,
		DiagramMenu,
		AutosaveStatus,
		TemplateName,
		PublishDropdownButton,
		RequestPublicationButton,
		RunPicker,
		ZoomBar,
		DebugButton,
		DiagramLayoutButton,
		DebugBar,
		ComplexNodeSettings,
		HistoryBar,
		// Registered under the former name: the search bar of the canvas keeps its tag in the toolbar.
		SearchBar: CanvasSearchBar,
		Catalog,
		CommonNodeSettings,
		ConnectionAux,
		ConnectionInout,
		DiagramA11yTexts,
		ToastWidget,
		ToastWarning,
		ToastAgentNotice,
		ToastErrorBlockNavigationButton,
		ToastFragmentReviewButton,
		NodeDataInspector,
		ToggleInspectorControl,
		NodeSettingsHeader,
		VersionDiffList,
		NotesLayer,
		NotesModeButton,
		HandToolButton,
		NoteComposer,
		NoteThread,
		FragmentLibraryWindow,
		SaveFragmentDialog,
		ContractWindowHost,
		DataViewEditorWindow,
		// Loaded on demand: the window and its form are the heavy half of the process data
		// feature, and the editor opens them by a menu item that most sessions never touch.
		ProcessDataWindow: BitrixVue.defineAsyncComponent(
			'bizprocdesigner.editor.process-data',
			'ProcessDataWindow',
		),
		TemplateNotFoundState,
		TestRunDialog,
		VersionViewBar,
		ViewModeBar,
		RestoreUndoBar,
		TemplateBusyBar,
	},
	provide(): {onBlockClick: (event: Event) => void}
	{
		return {
			onBlockClick: this.handleBlockClick,
			onToggleBlockActivation: this.handleToggleBlockActivation,
		};
	},
	props: {
		initTemplateId: {
			type: Number,
			default: 0,
		},
		initDocumentType: {
			type: Array, // todo: add type
			default: null,
		},
		initStartTrigger: {
			type: String,
			default: null,
		},
		initCanPublish: {
			type: Boolean,
			default: false,
		},
		// CFG-01. The server is the only authority on AI availability: null means the
		// assistant is not offered on this screen, and a missing param reads the same way.
		initCopilotOptions: {
			type: Object,
			default: null,
		},
		// TPL-02. The note a notification led here for. The page hands it over as a parameter of the
		// mounting: the address bar is read by the server, which has already dropped a value that is
		// no note at all.
		initNoteId: {
			type: Number,
			default: 0,
		},
		// DTO-01. The personal combos of the user, read from their options by the server. A portal
		// whose server does not send them yet leaves the editor on the defaults of the catalog.
		initHotkeys: {
			type: Object,
			default: null,
		},
		// 'view' opens a system AI-agent template read-only; initTemplateId is then the row of the grid.
		initMode: {
			type: String,
			default: 'edit',
		},
	},
	// eslint-disable-next-line max-lines-per-function
	setup(props): {...}
	{
		const initialProps = captureInitialEditorProps(props);
		const catalogStore = useCatalogStore();
		const notesStore = useNotesStore();
		// Set before anything else reads the store: the first load of the scheme already goes the way
		// of the view, and every write path stands behind the lock the view raises.
		const isViewMode = initialProps.initMode === EDITOR_MODE_VIEW;
		diagramStore().isViewMode = isViewMode;
		diagramStore().initEventListeners();
		diagramStore().canPublish = !isViewMode && initialProps.initCanPublish;
		// markRaw: the options are read once at editor init and handed to ui.text-editor as they
		// are, so a reactive proxy would be the only thing this module adds to a foreign contract
		diagramStore().copilotOptions = isViewMode || initialProps.initCopilotOptions === null
			? null
			: markRaw(initialProps.initCopilotOptions);
		diagramStore().isPilotFeatureAvailable = !isViewMode
			&& useFeature().isFeatureAvailable(FeatureCode.pilotPublication);
		// A system template is never run, so there are no values of a last run to show.
		if (isViewMode)
		{
			useAppStore().isDataInspectorPanelShown = false;
		}
		initDataViewEditorConnector();
		initProcessDataConnector();
		// Above the canvas, so the commands outside it (the layout of the scheme) read the ownership it shows.
		provideFrameOwnership(() => diagramStore().blocks);
		initTemplateBlocksConnector();
		const { makeSnapshot, setHandlers, commonSnapshotHandler, commonRevertHandler } = useHistory();
		const isDiagramDisabled = ref(true);
		const areOnboardingToursLaunched = ref(false);
		const historyDefinitions = useHistoryDefinitions();
		const historyIdentityField = '_a11yIdentity';
		const historyIdentity = getDiagramHistoryIdentity(diagramStore());
		historyIdentity.reconcile(diagramStore().blocks, diagramStore().connections);
		const snapshotHandler = (newState) => {
			const store = diagramStore();
			const state = store.templateBlockScope
				? { ...newState, blocks: store.blocks, connections: store.connections }
				: newState;

			historyIdentity.reconcile(store.blocks, store.connections);

			return {
				...commonSnapshotHandler(state),
				[historyIdentityField]: historyIdentity.capture(),
				templateConstants: markRaw(
					JSON.parse(JSON.stringify(diagramStore().template.CONSTANTS ?? {})),
				),
				...historyDefinitions.capture(),
				blockCurrentTimestamps: markRaw(JSON.parse(JSON.stringify(diagramStore().blockCurrentTimestamps))),
				connectionCurrentTimestamps: markRaw(JSON.parse(JSON.stringify(diagramStore().connectionCurrentTimestamps))),
			};
		};

		const revertHandler = (snapshot) => {
			if (snapshot[historyIdentityField])
			{
				historyIdentity.restore(snapshot[historyIdentityField]);
			}
			commonRevertHandler(detachHistorySnapshot(snapshot));
			historyDefinitions.restore(snapshot, (definitions) => {
				diagramStore().setTemplateBlockDefinitions(definitions);
			});
			diagramStore().setTemplateConstants(snapshot.templateConstants ?? {});
			diagramStore().setBlockCurrentTimestamps(snapshot.blockCurrentTimestamps);
			diagramStore().setConnectionCurrentTimestamps(snapshot.connectionCurrentTimestamps);
		};
		setHandlers({ snapshotHandler, revertHandler });

		const animationQueue = useAnimationQueue();
		// The queue of the animation outlives the editor: its step is deferred by a timer, and once
		// the scope is gone the step walks over a state nobody holds any more. Stopped through the
		// public stop() of the same instance, unconditionally - it is idempotent and does no harm to
		// a queue that was never started. Registered before every other disposal of this scope:
		// EffectScope.stop() runs them in order of registration and wraps none of them in a
		// try/catch, so a throw in an earlier one would leave the queue running.
		onScopeDispose(() => animationQueue.stop());

		const nodeSettingsSession = createNodeSettingsSession();
		provide(NODE_SETTINGS_SESSION_KEY, nodeSettingsSession);
		onScopeDispose(() => nodeSettingsSession.dispose());

		const {
			isStopAnimation,
			transform,
			blocksRectMap,
			portsRectMap,
			connections: diagramConnections,
			canvasWidth,
			canvasHeight,
			blockDiagramTop,
			blockDiagramLeft,
			blockDiagramRef,
			highlitedBlockIds,
			actionRegistry,
			inputState,
			isDisabledBlockDiagram,
			activeBlockId,
			activeBlockHolder,
			hooks,
		} = useBlockDiagram();
		const processNavigation = useProcessNavigation({
			activeBlockId,
			identity: historyIdentity,
			getCenter: getBlockCenter,
		});
		const activeIdentityKey = (id: ?string): ?string => {
			if (id === null)
			{
				return null;
			}
			historyIdentity.reconcile(diagramStore().blocks, diagramStore().connections);

			return historyIdentity.capture().blocks.find((block) => block.id === id)?.key ?? null;
		};
		const activePoolLane = useActivePoolLane();
		let activeSequence = 0;
		let revertInProgress = false;
		watch(activeBlockId, (after, before) => {
			if (!revertInProgress)
			{
				processNavigation.observeTransition({
					sequence: ++activeSequence, source: 'canvas', before, after,
				});
			}
		}, { flush: 'sync' });
		const onHistoryRevertStart = (context) => {
			revertInProgress = true;
			processNavigation.beginRevert();
			historyIdentity.reconcile(diagramStore().blocks, diagramStore().connections);
			const previousKey = historyIdentity.capture().blocks
				.find((block) => block.id === context.previousActiveId)?.key;
			context.resolveActiveId = () => {
				historyIdentity.reconcile(diagramStore().blocks, diagramStore().connections);

				return previousKey ? historyIdentity.resolveBlock(previousKey)?.id ?? null : null;
			};
		};

		const onHistoryRevertEnd = () => {
			void nextTick().then(() => {
				processNavigation.endRevert();
				revertInProgress = false;
			});
		};
		hooks.historyRevertStart.on(onHistoryRevertStart);
		hooks.historyRevertEnd.on(onHistoryRevertEnd);
		onScopeDispose(() => {
			hooks.historyRevertStart.off(onHistoryRevertStart);
			hooks.historyRevertEnd.off(onHistoryRevertEnd);
		});
		// The single point where the registry learns the combos: it is filled here, in the setup of
		// the editor, so every component that registers a handler by action id is already mounted on
		// a registry that knows the catalog.
		const hotkeysStore = useHotkeysStore();
		hotkeysStore.hydrate(actionRegistry, initialProps.initHotkeys);
		registerBrowserOverrideGuard(inputState, hotkeysStore)
			.forEach((unsubscribe) => onScopeDispose(unsubscribe));
		useKeyboardShortcuts([{
			keys: ['Escape'],
			preventDefault: false,
			handler: (event) => {
				const store = diagramStore();
				if (store.templateBlockScope && !isKeyboardBusyByOverlay())
				{
					event.preventDefault();
					store.exitTemplateBlockScope();
				}
			},
		}]);
		const scopeMediator = new BlockMediator();
		watch(() => diagramStore().templateBlockScope, () => {
			const settings = useNodeSettingsStore();
			scopeMediator.hideAllSettings({ shouldDiscardComplexSettings: !settings.isSaving });
			useNodeDataInspectorStore().resetDataInspector();
		}, { flush: 'sync' });

		const { setCamera, zoomOut } = useCanvas();
		const shiftedZoomOutCombo = normalizeCombo(['Mod', 'Shift', 'Minus']);
		useKeyboardShortcuts([{
			keys: ['Mod', 'Shift', 'Minus'],
			preventDefault: false,
			handler: (event: KeyboardEvent): void => {
				if (
					actionRegistry.isSuspended
					|| actionRegistry.getAction(shiftedZoomOutCombo) !== null
					|| toValue(isDisabledBlockDiagram)
					|| isKeyboardBusyByOverlay()
				)
				{
					return;
				}

				event.preventDefault();
				zoomOut(0.2);
			},
		}]);

		// The draft put in the mode of the notes - by a click on the schema or by the keyboard. A draft
		// is the whole note until its first message is sent (AC-007): nothing of it reaches the server
		// before that.
		const noteDraft = ref(null);

		// The selection on its way into the library: filled by a menu item, emptied by the window (API-02).
		const fragmentToSave = ref(null);
		const isFragmentLibraryShown = ref(false);
		// The place a fragment is added at: only the item of the canvas menu knows it, and by the time a
		// fragment is chosen the pointer has long left it. Without a place the insertion picks one itself.
		const fragmentInsertPoint = ref(null);
		// Subscribed synchronously in setup(), so the unsubscribe belongs to this scope: a reopened editor
		// piles no handlers on the bus.
		const showFragmentLibrary = (event: BaseEvent): void => {
			fragmentInsertPoint.value = event.getData()?.point ?? null;
			isFragmentLibraryShown.value = true;
		};
		EventEmitter.subscribe(FRAGMENT_LIBRARY_EVENTS.OPEN, showFragmentLibrary);
		onScopeDispose(() => EventEmitter.unsubscribe(FRAGMENT_LIBRARY_EVENTS.OPEN, showFragmentLibrary));
		// The single door into the dialog of saving: both menus reach it through this event, the one of a
		// single node and the one of a group selection (useSaveToLibrary).
		const showSaveFragmentDialog = (event: BaseEvent): void => {
			const { blocks, connections } = event.getData() ?? {};
			fragmentToSave.value = { blocks: blocks ?? [], connections: connections ?? [] };
		};
		EventEmitter.subscribe(FRAGMENT_LIBRARY_EVENTS.SAVE, showSaveFragmentDialog);
		onScopeDispose(() => EventEmitter.unsubscribe(FRAGMENT_LIBRARY_EVENTS.SAVE, showSaveFragmentDialog));
		// The index of the connections is owed to the set of them: a click reads it as it stands.
		const notesConnectionIndex = computed((): NoteConnectionIndex => (
			createConnectionIndex(diagramConnections.value)
		));
		// The element of the canvas a gesture swallowed by the capture is handed to. It is looked up
		// at the moment of the gesture: the canvas is built by the section above this one.
		const resolveNotesCanvasElement = (): HTMLElement | null => (
			toValue(blockDiagramRef)?.querySelector(CANVAS_TRANSFORM_SELECTOR) ?? null
		);
		// The drawn area of the canvas: the window of the form has to stand whole inside it.
		const notesViewport = computed((): { width: number, height: number } => ({
			width: toValue(canvasWidth),
			height: toValue(canvasHeight),
		}));
		// The drawn schema as the anchor utility reads it, taken at the moment of the click.
		const readNotesSchema = (): NotesSchema => ({
			nodeRects: blocksRectMap.value,
			portRects: portsRectMap.value,
			connections: diagramConnections.value,
			connectionIndex: notesConnectionIndex.value,
		});

		// The node the editor stands on, and only while it is the one: a selection of several says
		// nothing about the single place a note belongs to.
		const readSelectedNodeRect = (): NoteSchemaRect | null => {
			const selected = toValue(highlitedBlockIds) ?? [];

			if (selected.length !== 1)
			{
				return null;
			}

			const rects = blocksRectMap.value ?? {};
			const blockId = String(selected[0]);

			return Object.hasOwn(rects, blockId) ? rects[blockId] : null;
		};

		/**
		 * The point a draft goes to without a pointer: the corner a marker of the selected node would
		 * be pinned by (ALG-02), and the middle of the drawn area with nothing selected. A canvas that
		 * has not measured itself has no middle, and then there is no point to put a draft at.
		 */
		const readNoteKeyboardPoint = (): NotePoint | null => {
			const selectedRect = readSelectedNodeRect();

			if (selectedRect !== null)
			{
				return { x: Math.round(selectedRect.x), y: Math.round(selectedRect.y) };
			}

			const camera = toValue(transform);
			const zoom = Number(camera?.zoom);

			if (!Number.isFinite(zoom) || zoom <= 0)
			{
				return null;
			}

			return {
				x: Math.round(camera.x + (notesViewport.value.width / (2 * zoom))),
				y: Math.round(camera.y + (notesViewport.value.height / (2 * zoom))),
			};
		};

		// WCAG 2.1.1. From the point on it is the way of a click: the same reading of the schema pins
		// the draft to whatever is drawn under that point.
		const placeNoteDraftFromKeyboard = (): void => {
			const point = readNoteKeyboardPoint();

			if (point === null)
			{
				return;
			}

			noteDraft.value = noteDraftAt(diagramStore().templateId, readNotesSchema(), point);
		};
		const { isNotesMode, toggleNotesModeFromKeyboard } = useNotesModeKeyboard(
			noteDraft,
			placeNoteDraftFromKeyboard,
			{
				activePoolLane,
				activeBlockId,
				hasActivePool: (): boolean => (toValue(diagramStore().blocks) ?? []).some((block) => (
					block.id === activeBlockId.value && Array.isArray(block.node?.poolLanes)
				)),
				clearActivePool: (): void => {
					activeBlockHolder.value.block = null;
					activeBlockId.value = null;
				},
				// Read at the moment of a press, long after the hand mode below is set up.
				isHandMode: (): boolean => isHandMode.value === true,
			},
		);

		if (!isViewMode)
		{
			useKeyboardShortcuts([
				{
					actionId: EDITOR_ACTION_ID.TOGGLE_NOTES_MODE,
					handler: toggleNotesModeFromKeyboard,
				},
			]);
		}

		// The computed state and the refs of the editor are not there yet in setup(), so both are read
		// off the instance at the moment of a toggle.
		const editorInstance = getCurrentInstance();
		const { isHandMode, toggleHandMode, leaveHandMode } = useHandToolMode({
			isNotesMode,
			isCanvasLive: (): boolean => !editorInstance.proxy.isBlockDiagramDisabled,
			leaveNotesMode: createNotesExitForHand({
				isNotesMode,
				noteDraft,
				resolveComposer: (): NotesExitComposer | null => editorInstance.proxy.$refs.noteComposer ?? null,
			}),
		});
		// The view of a version and of a template is a read the canvas stays live for, so the hand is
		// offered there too: unlike the notes, it changes nothing.
		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.TOGGLE_HAND_TOOL,
				handler: (): void => {
					void toggleHandMode();
				},
			},
		]);

		const toastStore = useToastStore();
		const { getMessage } = useLoc();

		// One-shot watcher for completion of the current graph-apply animation.
		// Keep a reference to its stop() so the next apply can cancel an
		// unfinished watcher and prevent it from leaking.
		const setupScope = getCurrentScope();
		let stopAnimationCompletionWatch = null;

		// Leads the right panel over the nodes the agent adds. Its own mediator instance: the
		// series must not run into the guard of a show started by a click of the user.
		const settingsTour = createSettingsTour(new BlockMediator());

		TabHighlight.init();

		// Without the feature neither the visible-set bridge nor the visibilitychange listener is
		// created, so nothing ever fills the highlight store the cards read. The call must remain
		// synchronous in setup() so that onScopeDispose() inside it belongs to this scope.
		if (isExternalAiAgentAllowed())
		{
			initAgentHighlight();
		}

		// EVENT-01. The live channel of the discussions of this template. Subscribed synchronously in
		// setup(), so the unsubscribe is bound to this scope: a handler left behind would keep asking
		// the store of an editor that is gone. The template is read at the moment of the signal -
		// here the schema has not been loaded yet, and the store has no identifier to give.
		if (areTemplateNotesAvailable())
		{
			const unsubscribeFromNotes = initTemplateNotesPull((): number => diagramStore().templateId);
			onScopeDispose(unsubscribeFromNotes);
		}

		/**
		 * The markers of the notes are an addition over the schema, so they are read after it is on the
		 * screen and their refusal leaves the editor as it was. A template that has not been saved yet
		 * has no notes to read: the store keeps that out by the identifier it is given.
		 *
		 * @return boolean whether the list of the notes was read
		 */
		async function loadTemplateNotes(): Promise<boolean>
		{
			if (!areTemplateNotesAvailable())
			{
				return false;
			}

			try
			{
				await notesStore.loadNotes(diagramStore().templateId);

				return true;
			}
			catch (error)
			{
				handleResponseError(error);

				return false;
			}
		}

		/**
		 * TPL-02. The note a notification led here for. It is brought over once the schema is drawn and
		 * the markers are read: before that neither the geometry the note is pinned by nor the note
		 * itself is known. A note that is no longer there leaves the template open as usual (ERR-009).
		 *
		 * A list that was not read says nothing about the note: the refusal of the reading has already
		 * been named, and "the discussion is over" on top of it would be an explanation of its own and
		 * an untrue one.
		 */
		async function focusRequestedNote(areNotesLoaded: boolean): Promise<void>
		{
			const noteId = Number(props.initNoteId);

			if (!areNotesLoaded || !Number.isInteger(noteId) || noteId <= 0)
			{
				return;
			}

			// the notes have just arrived, and their markers are drawn by the canvas of the next frame
			await nextTick();

			await focusNote(noteId, notesStore.notes, readNotesSchema(), {
				viewport: {
					zoom: Number(toValue(transform)?.zoom),
					width: toValue(canvasWidth),
					height: toValue(canvasHeight),
					left: toValue(blockDiagramLeft),
					top: toValue(blockDiagramTop),
				},
				setCamera,
				openThread: (id: number): Promise<void> => notesStore.openThread(id),
				notifyUnavailable: (): void => toastStore.addWarning(getMessage(NOTE_UNAVAILABLE_MESSAGE_ID)),
			});
		}

		async function loadInitialEditorData(): Promise<void>
		{
			await Promise.all([
				diagramStore().refreshDiagramData({
					templateId: props.initTemplateId,
					documentType: props.initDocumentType,
					startTrigger: props.initStartTrigger,
				}),
				catalogStore.init(),
			]);
		}

		function subscribeToEditorUpdates(applyAgentUpdate: Function): void
		{
			if (!isViewMode)
			{
				initAiUpdatePull(applyAgentUpdate);
				initTemplateLockLostPull();
			}
		}

		const applyAgentUpdate = ({ blocks, connections, draftId, draftRevision, templateId, name, description }) => {
			// No available/unlocked external AI-agent feature — the update is
			// ignored entirely: no graph apply, no animation, no notification.
			// Without the feature the agent cannot even connect (the connect button
			// is closed), so legitimate updates are unaffected, and on the client it is an extra safety margin.
			if (!isExternalAiAgentAllowed())
			{
				return;
			}
			const currentDiagramStore = diagramStore();

			// The event addresses the user, not the tab, so it reaches every tab of every
			// template: resolveAgentDraftApply() drops the ones about a foreign template or
			// a foreign draft.
			const { shouldApply, draftIdToAdopt } = resolveAgentDraftApply({
				storeDraftId: currentDiagramStore.draftId,
				storeTemplateId: currentDiagramStore.templateId,
				incomingDraftId: draftId,
				incomingTemplateId: templateId,
			});

			if (!shouldApply)
			{
				return;
			}

			// What the server states about the draft is taken in before the write lock is
			// looked at: a tab that stops reading the draft id and the revision while it may
			// not write would come back to writing with stale ones. Only applying the graph
			// and animating it are held back by the lock.
			//
			// That return is what the reversible lock promises. A terminal one — the template
			// deleted, the rights revoked — promises no return, so its editor takes in nothing
			// at all: the header of a session told "the template is gone" must not go on
			// reporting saves of it.
			if (currentDiagramStore.terminalLockReason !== null)
			{
				return;
			}

			// The canvas of an open template block holds the graph of the block, while the event is
			// about the root one. The scope is left the way Escape leaves it, and the event is taken in
			// below the way the root takes it, within this same call: no write gets in between to carry
			// the old root graph or the old revision. Under the write lock nothing is written from the
			// scope, so the scope stays open and the event goes the way of the root.
			if (currentDiagramStore.templateBlockScope !== null && !currentDiagramStore.isWriteLocked)
			{
				currentDiagramStore.exitTemplateBlockScope();
				const message = getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SCOPE_CLOSED_BY_AGENT') ?? '';
				UI.Notification.Center.notify({ content: Text.encode(message) });
			}

			if (draftIdToAdopt !== null)
			{
				currentDiagramStore.setDraftId(draftIdToAdopt, true);
			}

			currentDiagramStore.setDraftRevision(draftRevision);

			// The agent has already saved the draft on the server. The time is written
			// before the animation queue on purpose: a graph whose blocks and connections
			// did not change leaves the queue empty and returns below, and that save would
			// otherwise stay invisible in the header until the next local one.
			currentDiagramStore.markExternalDraftSave();

			if (currentDiagramStore.isWriteLocked)
			{
				// The revision above is now newer than the graph on the canvas, so the next write
				// of this session would pass the check of the server with a graph that erases what
				// the agent has just done. The store reads the schema once before that write.
				currentDiagramStore.markSkippedAgentGraph();

				return;
			}

			// The metadata is applied where the graph is: after the write lock has been read. A tab
			// that skipped the graph rereads the schema before its next write, and the name and the
			// description come back with it - applied here they would stand beside a canvas that is
			// older than the draft they belong to.
			currentDiagramStore.applyAgentTemplateMetadata({ name, description });

			// The applying itself reports which blocks changed by properties: it mutates
			// the stored blocks in place, so afterwards no diff of its own is possible.
			const changedBlockIds = currentDiagramStore.updateExistedBlockProperties(blocks);

			const animatedItems = makeAnimationQueue(
				currentDiagramStore.blocks,
				currentDiagramStore.connections,
				blocks,
				connections,
			);

			highlightAgentChanges({ changedBlockIds, animatedItems, newBlocks: blocks });

			// Graph is unchanged — nothing to animate: show no toasts and
			// set no highlight (there will be no isStopAnimation false→true transition).
			if (animatedItems.length === 0)
			{
				return;
			}

			// Cancel the previous apply's unfinished watcher before showing the
			// new processing toast so it doesn't leak onto a different animation.
			stopAnimationCompletionWatch?.();
			stopAnimationCompletionWatch = null;

			// Start with the blue "processing" toast.
			toastStore.clearAllOfType(AI_AGENT_TOAST_TYPES.NOTICE);
			toastStore.addCustom(
				getMessage(AI_AGENT_MESSAGE_KEYS.PROCESS_PROCESSING),
				AI_AGENT_TOAST_TYPES.NOTICE,
				{ colorScheme: ToastColorScheme.Processing },
			);

			// start() synchronously sets isStopAnimation to false, so a watcher
			// registered after the start reacts exactly to the false→true transition
			// when this animation completes (we don't use immediate).
			animationQueue.start({ items: animatedItems });

			TabHighlight.onAgentAnimationStart();

			// Right after the start, before the first node appears: the tour subscribes to
			// the engine hook and must not miss it. Added nodes come in the order the queue
			// draws them; the queue length goes along with them because the series has to
			// outlive the whole queue: removals and connections included, and on a rebuilt
			// graph those outnumber the additions.
			settingsTour.start(
				animatedItems
					.filter((animatedItem) => animatedItem.type === ANIMATED_TYPES.BLOCK)
					.map((animatedItem) => animatedItem.item),
				animatedItems.length,
			);

			const registerCompletionWatch = () => watch(isStopAnimation, (isStopped: boolean): void => {
				if (!isStopped)
				{
					return;
				}

				// One-shot: stop ourselves, then replace the toast with the green
				// "completed" one.
				stopAnimationCompletionWatch?.();
				stopAnimationCompletionWatch = null;

				toastStore.clearAllOfType(AI_AGENT_TOAST_TYPES.NOTICE);
				toastStore.addCustom(
					getMessage(AI_AGENT_MESSAGE_KEYS.PROCESS_COMPLETED),
					AI_AGENT_TOAST_TYPES.NOTICE,
					{ colorScheme: ToastColorScheme.Completed },
				);

				// No more nodes will come: the only reliable end of the series.
				settingsTour.onAnimationFinished();
			});

			// Register the watcher in the setup() scope so it is guaranteed to be
			// disposed when the editor unmounts, even if the animation never finished.
			// Without a scope we don't register: a bare watch would leak outside the
			// effect scope. In setup() the scope always exists, so the real path
			// is unchanged.
			stopAnimationCompletionWatch = setupScope
				? setupScope.run(registerCompletionWatch)
				: null;
		};

		async function initApp()
		{
			try
			{
				await loadInitialEditorData();

				// Nothing of the view is written, so neither a draft of the agent nor a lost lease can
				// reach it.
				subscribeToEditorUpdates(applyAgentUpdate);
			}
			catch (error)
			{
				handleResponseError(error);
			}
			finally
			{
				isDiagramDisabled.value = false;
			}

			makeSnapshot();

			void loadTemplateNotes().then(focusRequestedNote);
		}

		initApp();

		return {
			// The header is the only region the layout does not own: it arrives there as slot
			// content, so its name is written here, next to the element it names.
			headerRegionLabel: getMessage('BIZPROCDESIGNER_EDITOR_REGION_HEADER_ARIA_LABEL'),
			isDiagramDisabled,
			areOnboardingToursLaunched,
			makeSnapshot,
			isNotesMode,
			processNavigation,
			activeIdentityKey,
			currentConnectionId: processNavigation.currentConnectionId,
			isHandMode,
			toggleHandMode,
			leaveHandMode,
			noteDraft,
			notesStore,
			fragmentToSave,
			isFragmentLibraryShown,
			fragmentInsertPoint,
			notesCamera: transform,
			notesViewport,
			readNotesSchema,
			resolveNotesCanvasElement,
			loadTemplateNotes,
			FeatureCode,
			blockDiagramSlotNames: BLOCK_SLOT_NAMES,
			connectionSlotNames: CONNECTION_SLOT_NAMES,
			diagramA11y: useDiagramA11yStore(),
			dragItemSlotNames: DRAG_ITEM_SLOT_NAMES,
			toast: {
				blockToastTypes: BLOCK_TOAST_TYPES,
				sharedTypes: SHARED_TOAST_TYPES,
				aiAgentTypes: AI_AGENT_TOAST_TYPES,
			},
			blockColors: ICON_BG_COLORS,
			frameColors: FRAME_BG_COLORS,
			backdropBlockTypes: BACKDROP_BLOCK_TYPES,
			debugButtonActionId: EDITOR_ACTION_ID.TOGGLE_DEBUG_BAR,
		};
	},
	computed:
	{
		...mapWritableState(
			diagramStore,
			[
				'documentTypeSigned',
				'templateId',
			],
		),
		...mapState(
			diagramStore,
			[
				'isTemplateNotFound',
				'isEditorReadonly',
				'isViewMode',
				'isVersionViewMode',
				'isVersionViewTransitionInProgress',
				'isRestoreInProgress',
				'isWriteLocked',
				'templateBlockScope',
				'isBusy',
				'busyLock',
				'canUndoRestore',
				'canPublish',
				'canPublishToPilotAudience',
			],
		),
		// State of the panels that float over the canvas: the fit of the overview has to know which
		// edges of it they cover.
		...mapState(useAppStore, [
			'isShownRightPanel',
			'isDataInspectorPanelShown',
			'isShownDebugBar',
		]),
		...mapState(useCatalogStore, [
			'isExpandedCatalog',
		]),
		...mapState(useDataViewDefinitionStore, {
			isTableSettingsPanelShown: 'isOpen',
		}),
		...mapState(useTestRunStore, {
			isTestRunDialogOpen: 'isDialogOpen',
			isTestRunActive: (store): boolean => store.activeRun !== null,
			testRunTracedSessionId: 'tracedSessionId',
		}),
		...mapState(diagramStore, {
			testRunCanvasGeneration: 'testRunCanvasGeneration',
		}),
		isBlockDiagramDisabled(): boolean
		{
			// A published version and a system template in the view on the canvas are a read, not a write:
			// the settings of their nodes must open, so the canvas stays live and every write path is closed
			// by isWriteLocked on its own. A restore in flight is the exception - it replaces the graph under
			// the hands.
			const isReading = (this.isVersionViewMode || this.isViewMode) && !this.isRestoreInProgress;

			return this.isDiagramDisabled || (this.isWriteLocked && !isReading);
		},
		// The summary of the scheme speaks of a scheme there is: none while it is loading or when it is
		// not found. A write lock is no reason to hush it - a view reads the scheme above all.
		isDiagramSummaryShown(): boolean
		{
			return !this.isDiagramDisabled && !this.isTemplateNotFound;
		},
		// The overlay covers the canvas over a living lease of somebody else and over nothing else: a
		// template that has come free takes the session back to work instead of putting up a screen. The
		// view leases nothing, and its own bar stands in place of the overlay.
		isBusyOverlayVisible(): boolean
		{
			return this.busyLock !== null
				&& !this.isViewMode
				&& !this.isVersionViewMode
				&& !this.isTemplateNotFound
			;
		},
		isCatalogVisible(): boolean
		{
			return !this.isViewMode
				&& !this.isVersionViewMode
				&& !this.isVersionViewTransitionInProgress
				&& !this.isRestoreInProgress
				&& !this.isBusyOverlayVisible;
		},
		isCatalogDragDisabled(): boolean
		{
			return this.isWriteLocked;
		},
		/**
		 * Edges of the canvas the panels of the editor cover at this moment. The fit of the overview
		 * reads them when it runs, so a panel that opens or closes is accounted for without anything
		 * being remounted, and only the overview moves: the scheme itself is not written to.
		 *
		 * The only reader is the zoom bar, and the busy overlay takes it down together with the rest of
		 * the workspace panels, so the value is asked for only while that overlay is gone: no edge here
		 * has to answer for it.
		 */
		diagramViewportInsets(): { top: number, right: number, bottom: number, left: number }
		{
			const catalogWidth = this.isExpandedCatalog ? CATALOG_WIDTH_EXPANDED : CATALOG_WIDTH_COLLAPSED;

			// The data inspector and the table editor stand to the left of the settings panel and open
			// only together with it, so the covered edge is the two of them one after the other.
			const isInspectorShown = this.isShownRightPanel
				&& (this.isDataInspectorPanelShown || this.isTableSettingsPanelShown);

			// The toolbars are a row of buttons pinned to the top and to the bottom of the canvas; the
			// zoom bar the command is called from is one of them.
			const toolbarBand = PANEL_EDGE_GAP + TOOLBAR_ROW_HEIGHT;

			// The debug bar takes the whole bottom of the canvas and the layout lifts the bottom toolbar
			// above it, so the covered strip is the row in its raised place.
			const bottomBand = this.isShownDebugBar
				? DEBUG_BAR_TOOLBAR_OFFSET + TOOLBAR_ROW_HEIGHT
				: toolbarBand;

			return {
				top: toolbarBand,
				right: (this.isShownRightPanel ? PANEL_EDGE_GAP + SETTINGS_PANEL_WIDTH : 0)
					+ (isInspectorShown ? DATA_INSPECTOR_PANEL_WIDTH : 0),
				bottom: bottomBand,
				left: this.isCatalogVisible ? PANEL_EDGE_GAP + catalogWidth : 0,
			};
		},
		// The debug bar is where the test run starts, and a system template in the view is never run.
		isDebugBarAvailable(): boolean
		{
			const { isFeatureAvailable } = useFeature();

			return !this.isViewMode && isFeatureAvailable('debugBar');
		},
		isNotesFeatureAvailable(): boolean
		{
			return areTemplateNotesAvailable();
		},
		// The one note whose thread stands over the schema: the store alone knows it (AC-012).
		openedNoteId(): number | null
		{
			return this.notesStore.openedNoteId;
		},
		/**
		 * The point of the screen the draft stands at, counted by the camera the canvas draws itself
		 * with. It is read anew on every change of that camera and not snapped at the click: the form
		 * travels with the place of the schema it belongs to, the way a marker and an open thread do.
		 */
		noteDraftAnchor(): NotePoint
		{
			const camera = this.notesCamera;
			const zoom = Number(camera?.zoom);

			if (this.noteDraft === null || !Number.isFinite(zoom) || zoom <= 0)
			{
				return { x: 0, y: 0 };
			}

			return {
				x: Math.round((this.noteDraft.position.x - camera.x) * zoom),
				y: Math.round((this.noteDraft.position.y - camera.y) * zoom),
			};
		},
		isExternalAiAgentAvailable(): boolean
		{
			const { isFeatureAvailable } = useFeature();

			return isFeatureAvailable(FeatureCode.externalAiAgent);
		},
		isExternalAiAgentLocked(): boolean
		{
			const { isFeatureLocked } = useFeature();

			return isFeatureLocked(FeatureCode.externalAiAgent);
		},
		// The tour points at the connect button of the toolbar: without the feature there is no
		// button, a locked feature answers with an upsell instead of a popup, and a template that
		// is gone has no toolbar to point at. A template busy under somebody else hides the toolbar
		// too, and there the tour waits for the lock to go instead of being turned off for good.
		isConnectAgentOnboardingAvailable(): boolean
		{
			return !this.isViewMode
				&& this.isExternalAiAgentAvailable
				&& !this.isExternalAiAgentLocked
				&& !this.isTemplateNotFound
			;
		},
	},
	watch: {
		templateId(value: number, previousValue: number)
		{
			// The address keeps the row of the grid the page was opened by: the view answers with the id
			// of the system template, which reloads as nothing. It has no notes and no runs to read either.
			if (this.isViewMode)
			{
				return;
			}

			if (value > 0)
			{
				updateIdUrl(value);
			}

			// The template has just been saved for the first time and only now has notes to read. The
			// single reading of them at the start of the editor fell on a template with no identifier
			// of its own, and without this one the limits and the recognition of a lost right (ERR-005)
			// would stay out until the page is reloaded. An editor opened with an identifier is left
			// alone: there the list has been read already, and this would read it a second time.
			const hadTemplateId = previousValue > 0;
			const openedWithTemplateId = this.initTemplateId > 0;
			if (value > 0 && !hadTemplateId && !openedWithTemplateId)
			{
				void this.loadTemplateNotes();
			}

			if (value > 0)
			{
				void restoreTestRun();
			}
		},
		// The tour points at the loaded toolbar: while the diagram loads a guide would hang over the
		// skeleton.
		isDiagramDisabled(isDisabled: boolean): void
		{
			if (isDisabled)
			{
				return;
			}

			this.launchOnboardingTours();
		},
		// A template held by somebody else has no toolbar at all, and isDiagramDisabled does not
		// change a second time: the lock going away is the moment the tours get their anchor back.
		isBusyOverlayVisible(isVisible: boolean): void
		{
			if (isVisible)
			{
				return;
			}

			this.launchOnboardingTours();
		},
		// A canvas that goes down - a load, a restore, a fatal error - takes the hand mode with it.
		isBlockDiagramDisabled(isDisabled: boolean): void
		{
			if (isDisabled)
			{
				this.leaveHandMode();
			}
		},
		/**
		 * Leaving the mode leaves nothing behind - a draft outliving it would have no canvas to
		 * belong to - but a draft with text in it is not nothing: the same question the composer
		 * asks about its own Escape and cancel is owed here too (WCAG 3.3.4), because since the
		 * background Escape fallback a mode-exit can now fire with the focus nowhere near the form.
		 * A refusal to give the text up undoes the exit, the way a refused thread switch undoes
		 * itself below; the composer's own `created`/`cancel` handlers clear the draft once it does
		 * confirm, so this only clears it here when there is no composer mounted to ask through.
		 */
		async isNotesMode(isOn: boolean): Promise<void>
		{
			if (isOn || this.noteDraft === null)
			{
				return;
			}

			const composer = this.$refs.noteComposer ?? null;

			if (composer === null)
			{
				this.noteDraft = null;

				return;
			}

			const isClosed = await composer.requestClose();

			if (!isClosed)
			{
				this.isNotesMode = true;
			}
		},
		/**
		 * One window of the notes stands over the schema at a time (task 743507): a thread opened by
		 * its marker takes the place of a draft being written. The draft answers for the text written
		 * into it, and a refusal to give that text up leaves the thread closed again.
		 */
		async openedNoteId(noteId: number | null): Promise<void>
		{
			if (noteId === null || this.noteDraft === null)
			{
				return;
			}

			const composer = this.$refs.noteComposer ?? null;

			if (composer === null)
			{
				this.noteDraft = null;

				return;
			}

			const isClosed = await composer.requestClose();

			if (!isClosed)
			{
				this.notesStore.closeThread();
			}
		},
		// a just started run, one already over by its start and a run found after reload are watched from here
		testRunTracedSessionId(sessionId: number | null): void
		{
			if (sessionId !== null)
			{
				useAppStore().showDebugBar();
				useTestRunWatch().startWatch();
			}
		},
		// a load or a save of the canvas after the watch of a finished run is over: the version is confirmed anew
		testRunCanvasGeneration(): void
		{
			void useTestRunWatch().recheckRunVersion();
		},
	},
	unmounted(): void
	{
		useTestRunWatch().stopWatch();
		useTestRunStore().settleNodeStateDisplay();
	},
	methods: {
		// The registry gets the <header> of the component and not the wrapper of the layout: the
		// focus on the wrapper is a nameless generic node and a reader says nothing about it.
		setHeaderRegion(header: ?Object): void
		{
			const element = header?.$el ?? null;

			if (element instanceof HTMLElement)
			{
				registerRegion(EDITOR_REGION_ID.HEADER, element, this.headerRegionLabel);
			}
			else
			{
				unregisterRegion(EDITOR_REGION_ID.HEADER);
			}
		},
		/**
		 * The tour is queued once per editor. It needs a loaded toolbar to point at, so a skeleton over
		 * the canvas and a lock of somebody else hiding the panels leave the queue alone until they go.
		 */
		launchOnboardingTours(): void
		{
			if (this.areOnboardingToursLaunched || this.isDiagramDisabled || this.isBusyOverlayVisible)
			{
				return;
			}

			if (!this.isConnectAgentOnboardingAvailable)
			{
				return;
			}

			this.areOnboardingToursLaunched = true;

			// The launcher turns itself off once its queue runs dry, and a banner registered past
			// that moment is never launched. The tour below is queued after the diagram has
			// loaded - late enough to meet a drained launcher, so it is revived first, the way
			// the booking and crm dispatchers do it. Availability is checked here while the
			// dismissed flags live inside show(), so the shared launcher may make one idle
			// spin and disable itself again.
			if (!AutoLauncher.isEnabled())
			{
				AutoLauncher.enable();
			}

			this.$nextTick(() => {
				ConnectAgentOnboarding.show();
			});
		},
		handleToggleBlockActivation(blockId: BlockId): void
		{
			diagramStore().toggleBlockActivation(blockId);
		},
		/**
		 * A click in the mode puts a draft where it landed: the anchor comes from what is drawn under
		 * that point, and the form of the first message is what turns the draft into a note (AC-007).
		 * The point is read in the coordinates of the canvas, so the marker of the note that follows
		 * lands exactly where the draft was put.
		 */
		async handleNotesCanvasClick(event: MouseEvent): Promise<void>
		{
			// A place taken by a window of a note is not free yet: the click closes that window, and
			// the next one puts a note there (task 743507). Whether the window agreed to close changes
			// nothing here - the click was spent on it either way.
			if (await this.closeOpenNoteWindow())
			{
				return;
			}

			const camera = this.notesCamera;
			const zoom = Number(camera?.zoom);

			// the canvas has not measured itself yet, so there is no point of it to put a draft at
			if (!Number.isFinite(zoom) || zoom <= 0)
			{
				return;
			}

			const point = {
				x: Math.round((event.offsetX / zoom) + camera.x),
				y: Math.round((event.offsetY / zoom) + camera.y),
			};

			// The draft alone: where it is drawn is counted from the camera every time, and a point of
			// the screen kept here would be the one point of the whole layer that stayed behind.
			this.noteDraft = noteDraftAt(this.templateId, this.readNotesSchema(), point);
		},
		/**
		 * Whether a window of the notes stood over the schema and was asked to close. The window
		 * answers for what is written into it: an unsent message leaves it only once that is confirmed,
		 * and a refusal keeps both the window and the text.
		 */
		async closeOpenNoteWindow(): Promise<boolean>
		{
			if (this.noteDraft !== null)
			{
				await this.$refs.noteComposer?.requestClose();

				return true;
			}

			if (this.openedNoteId !== null)
			{
				await this.$refs.noteThread?.requestClose();

				return true;
			}

			return false;
		},
		/**
		 * The gesture the capture swallowed, handed over to the canvas below. The capture covers the
		 * whole drawn area, and `bizprocdesigner.block-diagram` listens on its own element, so without this the
		 * schema could neither be dragged nor scaled while the mode is on. A copy of the event is
		 * dispatched on that element, and the canvas answers it the way it answers its own.
		 */
		handleNotesCanvasGesture(event: MouseEvent): void
		{
			if (!isNotesCanvasGesture(event))
			{
				return;
			}

			const canvas = this.resolveNotesCanvasElement();

			if (canvas === null)
			{
				return;
			}

			const copy = copyCanvasGesture(event);
			canvas.dispatchEvent(copy);

			// The canvas stops what it has to stop - the page scrolling under a wheel, the autoscroll
			// of a middle button - on the event it was given, and that is the copy. The same is
			// stopped here, on the gesture that really happened.
			if (copy.defaultPrevented)
			{
				event.preventDefault();
			}
		},
		// The note is written and the mode stays on (AC-007): the next place of the schema is one
		// click away, and the marker of the note just written comes from the store with the layer.
		handleNoteCreated(): void
		{
			this.noteDraft = null;
		},
		handleNoteDraftCancel(): void
		{
			this.noteDraft = null;
		},
		handleSaveFragmentClose(): void
		{
			this.fragmentToSave = null;
		},
		handleFragmentLibraryClose(): void
		{
			this.isFragmentLibraryShown = false;
			this.fragmentInsertPoint = null;
		},
		// A refusal does not close the window: the fragment may become insertable a moment later, and
		// the list is worth keeping open either way. The overlay of a busy template leaves the canvas
		// unmounted, and then there is nothing to add to at all.
		//
		// The place is spent by the insertion it pointed at: it stands for one click of the menu, and
		// the next insertion from the same open window lands to the right of the scheme instead of on
		// top of the first one. A refusal is not an insertion and leaves the place alone.
		async handleFragmentInsert(fragmentId: number): Promise<void>
		{
			const outcome = await this.$refs.blockDiagram?.insertFragment(fragmentId, this.fragmentInsertPoint);
			if (outcome?.isRefused === false)
			{
				this.fragmentInsertPoint = null;
			}
		},
		// The catalog raises a request and knows nothing of the canvas, exactly as the library window
		// does: the card becomes a block here, and the canvas decides whether it takes it.
		handleAddNode(item: CatalogMenuItem): void
		{
			if (this.isBlockDiagramDisabled)
			{
				return;
			}

			this.$refs.blockDiagram?.addCatalogNode(prepareNewBlock(item));
		},
	},
	template: `
		<AppLayout :hideWorkspacePanels="isBusyOverlayVisible">
			<template #skeleton>
				<AppSkeleton
					v-if="isDiagramDisabled"
				/>
				<TemplateNotFoundState
					v-else-if="isTemplateNotFound"
				/>
			</template>

			<template #header>
				<AppHeader
					:ref="setHeaderRegion"
					class="editor-chart-a11y-focus-ring"
					:aria-label="headerRegionLabel"
					tabindex="-1"
				>
					<template #templateName>
						<TemplateName/>
					</template>

					<template v-if="!isViewMode" #autosaveStatus>
						<AutosaveStatus/>
					</template>

					<template v-if="!isViewMode" #diagramMenu>
						<RunPicker/>
						<DiagramMenu/>
					</template>

					<template #publishButton>
					<PublishDropdownButton
						v-if="!isViewMode && canPublish"
						:readonly="isTemplateNotFound || isWriteLocked"
					/>
					<RequestPublicationButton
					v-else-if="!isViewMode && !isEditorReadonly"
						:readonly="isTemplateNotFound || isWriteLocked"
					/>
					</template>
				</AppHeader>
			</template>

			<template #diagram>
				<!-- The texts go first in the region and share the fate of the canvas: a template held by
					somebody else has neither. -->
				<DiagramA11yTexts
					v-if="!isBusyOverlayVisible"
					:enabled="isDiagramSummaryShown"
				/>
				<ScopeBar/>
				<TemplateBusyBar v-if="isBusyOverlayVisible"/>
				<BlockDiagram
					v-else
					ref="blockDiagram"
					v-model:handMode="isHandMode"
					:notesMode="isNotesMode"
					:disabled="isBlockDiagramDisabled"
					:navigationOrder="processNavigation.navigationOrder"
					:activeIdentityKey="activeIdentityKey"
					:currentConnectionId="currentConnectionId"
					:enableGrouping="true"
				>
					<template #[blockDiagramSlotNames.SIMPLE]="{ block }">
						<BlockSimple :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.TRIGGER]="{ block }">
						<BlockTrigger :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.COMPLEX]="{ block }">
						<BlockComplex :block="block"/>
					</template>
					<template #[blockDiagramSlotNames.TEMPLATE_BLOCK]="{ block }">
						<BlockTemplateUsage :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.TOOL]="{ block }">
						<BlockTool :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.FRAME]="{ block }">
						<BlockFrame :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.COMMENT]="{ block }">
						<BlockComment :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.POOL]="{ block }">
						<BlockPool :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.OPERATORS]="{ block }">
						<BlockOperator :block="block"/>
					</template>

					<template #[blockDiagramSlotNames.SERVICES]="{ block }">
						<BlockService :block="block"/>
					</template>

					<template #[connectionSlotNames.DEFAULT]="{ connection }">
						<ConnectionInout
							:connection="connection"
							:currentBranch="connection.id === currentConnectionId"
							v-bind="diagramA11y.connectionAttrs()"
						/>
					</template>

					<template #[connectionSlotNames.AUX]="{ connection }">
						<ConnectionAux
							:connection="connection"
							v-bind="diagramA11y.connectionAttrs()"
						/>
					</template>
				</BlockDiagram>
				<SaveFragmentDialog
					v-if="fragmentToSave !== null"
					:blocks="fragmentToSave.blocks"
					:connections="fragmentToSave.connections"
					@close="handleSaveFragmentClose"
				/>
				<FragmentLibraryWindow
					v-if="isFragmentLibraryShown"
					@close="handleFragmentLibraryClose"
					@insert="handleFragmentInsert"
				/>
				<ContractWindowHost/>
			</template>

			<template #notes-layer>
				<!-- The capture stands before the markers on purpose: a note already written is above
					it and still opens by a click, while everywhere else the click starts a new one.
					Only the click belongs to the mode: the wheel and a drag by any other button are
					handed on to the canvas, which stays movable and scalable with the mode on.
					How it is drawn, the pointer of the mode included, is notes-layer.css. -->
				<div
					v-if="isNotesFeatureAvailable && isNotesMode"
					class="editor-chart-notes-capture"
					:data-testid="$testId('bizprocdesigner-notes-capture')"
					@click="handleNotesCanvasClick"
					@mousedown="handleNotesCanvasGesture"
					@mousemove="handleNotesCanvasGesture"
					@wheel="handleNotesCanvasGesture"
				></div>
				<NotesLayer
					v-if="isNotesFeatureAvailable"
					:templateId="templateId"
					:inert="isHandMode"
				/>
				<NoteComposer
					v-if="isNotesFeatureAvailable && noteDraft !== null"
					ref="noteComposer"
					:draft="noteDraft"
					:x="noteDraftAnchor.x"
					:y="noteDraftAnchor.y"
					:viewportWidth="notesViewport.width"
					:viewportHeight="notesViewport.height"
					@created="handleNoteCreated"
					@cancel="handleNoteDraftCancel"
				/>
				<!-- The thread of the open note stands above the markers and is pinned to its own the
					same way they are: which note is open is held by the store alone (AC-012). Under the
					write lock of the editor the discussion is read and nothing is written into it. -->
				<NoteThread
					v-if="isNotesFeatureAvailable"
					ref="noteThread"
					:templateId="templateId"
					:readonly="isWriteLocked"
				/>
			</template>

			<template #catalog>
				<Catalog
					v-if="isCatalogVisible"
					:dragDisabled="isCatalogDragDisabled"
					@addNode="handleAddNode"
				>
					<template #[dragItemSlotNames.simple]="{ item }">
						<BlockSimple :block="item"/>
					</template>

					<template #[dragItemSlotNames.trigger]="{ item }">
						<BlockTrigger :block="item"/>
					</template>

					<template #[dragItemSlotNames.complex]="{ item }">
						<BlockComplex :block="item"/>
					</template>
					<template #[dragItemSlotNames.templateBlock]="{ item }">
						<BlockTemplateUsage :block="item"/>
					</template>

					<template #[dragItemSlotNames.tool]="{ item }">
						<BlockTool :block="item"/>
					</template>

					<template #[dragItemSlotNames.frame]="{ item }">
						<BlockFrame :block="item" drag-preview/>
					</template>

					<template #[dragItemSlotNames.comment]="{ item }">
						<BlockComment :block="item" drag-preview/>
					</template>

					<template #[dragItemSlotNames.pool]="{ item }">
						<BlockPool :block="item"/>
					</template>

					<template #[dragItemSlotNames.operators]="{ item }">
						<BlockOperator :block="item"/>
					</template>

					<template #[dragItemSlotNames.services]="{ item }">
						<BlockService :block="item"/>
					</template>
				</Catalog>
			</template>

			<template #top-right-toolbar>
				<template v-if="!isBusyOverlayVisible">
					<template v-if="!isViewMode">
						<ConnectAgentButton
							v-if="isExternalAiAgentAvailable"
							:templateId="templateId"
							:locked="isExternalAiAgentLocked"
						/>
					</template>
					<!-- History steps belong to the root scheme: a block opened on the canvas has none. -->
					<HistoryBar v-if="!isViewMode" :disabled="templateBlockScope !== null"/>
					<SearchBar/>
				</template>
			</template>

			<template #bottom-right-toolbar>
				<template v-if="!isBusyOverlayVisible">
					<DebugButton
						v-if="isDebugBarAvailable"
						:actionId="debugButtonActionId"
						:isShownDebugBar="isShownDebugBar"
						:isTestRunActive="isTestRunActive"
					/>
					<div
						class="editor-chart-app-layout__diagram-controls"
						:data-testid="$testId('diagramControls')"
					>
						<DiagramLayoutButton/>
						<NotesModeButton
							v-if="isNotesFeatureAvailable"
							v-model="isNotesMode"
							:readonly="isWriteLocked"
							:templateId="templateId"
						/>
						<HandToolButton
							:active="isHandMode"
							:disabled="isBlockDiagramDisabled"
							@toggle="toggleHandMode"
						/>
						<div class="editor-chart-app-layout__diagram-controls-separator"/>
						<ZoomBar
							:stepZoom="0.2"
							:blockColors="blockColors"
							:frameColors="frameColors"
							:backdropBlockTypes="backdropBlockTypes"
							:viewportInsets="diagramViewportInsets"
							zoomShortcutFieldSelector=".editor-chart-catalog-input__input, [data-block-diagram-search-input]"
							flat
						/>
					</div>
				</template>
			</template>

			<template #debug-bar-toolbar>
				<DebugBar v-if="isDebugBarAvailable && !isBusyOverlayVisible" />
			</template>

			<template #top-middle-anchor>
				<ViewModeBar v-if="isViewMode"/>
				<VersionViewBar v-else-if="isVersionViewMode"/>
				<RestoreUndoBar v-else-if="canUndoRestore && !isBusyOverlayVisible"/>
				<ToastWidget>

					<template #[toast.sharedTypes.WARNING]="{ message }">
						<ToastWarning
							:message="message"
							:closeable="true"
						/>
					</template>

					<template #[toast.blockToastTypes.ACTIVITY_PUBLIC_ERROR]="{ message }">
						<ToastWarning
							:message="message"
							:closeable="true"
						>
							<template #contentEnd>
								<ToastErrorBlockNavigationButton/>
							</template>
						</ToastWarning>
					</template>

					<template #[toast.blockToastTypes.FRAGMENT_INSERT_OUTCOME]="{ message }">
						<ToastWarning
							:message="message"
							:closeable="true"
							data-testid="bizprocdesigner-fragment-insert-outcome"
						>
							<template #contentEnd>
								<ToastFragmentReviewButton/>
							</template>
						</ToastWarning>
					</template>

					<template #[toast.aiAgentTypes.NOTICE]="{ message, colorScheme }">
						<ToastAgentNotice
							:message="message"
							:color-scheme="colorScheme"
							:closeable="true"
						/>
					</template>

				</ToastWidget>
			</template>

			<template #settings>
				<CommonNodeSettings>
					<template #header="{ block, moreMenuItems, onDeletedBlock }">
						<NodeSettingsHeader
							:block="block"
							:moreMenuItems="templateBlockScope ? [] : moreMenuItems"
							@deletedBlock="onDeletedBlock"
						/>
						<VersionDiffList v-if="isVersionViewMode && block" :blockId="block.id"/>
					</template>
					<template v-if="!isViewMode" #data-inspector-toggle>
						<ToggleInspectorControl />
					</template>
				</CommonNodeSettings>

				<ComplexNodeSettings>
					<template #header="{ block, moreMenuItems, onDeletedBlock }">
						<NodeSettingsHeader
							:block="block"
							:moreMenuItems="templateBlockScope ? [] : moreMenuItems"
							@deletedBlock="onDeletedBlock"
						/>
						<VersionDiffList v-if="isVersionViewMode && block" :blockId="block.id"/>
					</template>
					<template v-if="!isViewMode" #data-inspector-toggle>
						<ToggleInspectorControl />
					</template>
				</ComplexNodeSettings>
			</template>

			<template #settings-data-inspector>
				<NodeDataInspector v-if="!isViewMode" />
			</template>

			<template #settings-table-settings>
				<DataViewEditorWindow/>
			</template>

			<template #settings-process-data>
				<ProcessDataWindow/>
			</template>
		</AppLayout>

		<TestRunDialog v-if="isTestRunDialogOpen"/>
	`,
};
