import { Type } from 'main.core';
import { toRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';

import { type ApiError } from '../../../shared/api';
import { useNodeDataInspectorStore } from '../../../shared/stores/node-data-inspector-store';
import { getErrorCode, getErrorCustomData, handleResponseError } from '../../../shared/utils';
import { diagramStore as useDiagramStore } from '../../blocks/stores/diagram';
import { projectTraceLabels } from '../../debug-bar/api';
import { DEBUG_BAR_CONFIG, DEBUG_TRACE_TYPES } from '../../debug-bar/constants';
import { useRunDiagnosticsStore } from '../../run-diagnostics';
import { type DebugTraceSchema, type TestRunNodeSnapshot } from '../../debug-bar/types';
import { testRunApi, TestRunErrorCode } from '../api';
import {
	TEST_RUN_DECISIONS,
	TEST_RUN_NODE_EVENTS,
	TEST_RUN_NODE_RESULTS,
	TEST_RUN_NODE_STATES,
	type TestRunNodeState,
} from '../constants';
import { NodeStateDisplay, type NodeStateChange } from '../lib/node-state-display';
import { useNodeSettingsStore } from './node-settings-store.ts';
import { errorMessageOf } from '../lib/trace-error-message';
import {
	type ActiveRun,
	type LastRun,
	type PendingTask,
	type PendingTaskButton,
	type ProductionValuesResponse,
	type ProductionValuesSnapshot,
	type RunForm,
	type SavedRun,
	type StartedRun,
	type StartTestRunPayload,
	type TestRunNodeDecision,
} from '../types';

const NODE_START_KEY = 'CBPWorkflow::executeActivity';
const NODE_OUTCOME_KEY = 'CBPWorkflow::closeActivity';
const PIN_DECISION = 'pinned';

// A trace written before the closed event codes tells its family by the key alone.
const NODE_EVENT_BY_TRACE_KEY = Object.freeze({
	[NODE_START_KEY]: TEST_RUN_NODE_EVENTS.START,
	[NODE_OUTCOME_KEY]: TEST_RUN_NODE_EVENTS.OUTCOME,
	'CBPWorkflow::skipActivity': TEST_RUN_NODE_EVENTS.SKIP,
	'CBPWorkflow::testRunDecision': TEST_RUN_NODE_EVENTS.TEST_RUN_DECISION,
});

// The journal shows the tail of the run, four pages of the panel; node states are kept for the whole run.
const MAX_KEPT_TRACES = DEBUG_BAR_CONFIG.DEFAULT_TRACES_PAGE_SIZE * 4;

/**
 * How the names of the traces of a session reach the canvas. An ordinary run names the blocks themselves;
 * a protected run names opaque aliases, and only its snapshot proves which block an alias is. The current
 * fingerprint of the snapshot is the answer of the server for one load or save of the canvas, its generation.
 */
type NodeLink = {
	sessionId: number;
	isProtected: boolean;
	snapshot: TestRunNodeSnapshot | null;
	canvasGeneration: number | null;
};

type TestRunState = {
	activeRun: ActiveRun | null;
	savedRun: SavedRun | null;
	lastRun: LastRun | null;
	statusTemplateId: number | null;
	form: RunForm | null;
	isStarting: boolean;
	isSkippingWait: boolean;
	answeringTaskIds: number[];
	inFlightAnswerTaskIds: number[];
	dialogBlockId: string | null;
	repeatRefusal: { blockId: string, error: ApiError } | null;
	traces: DebugTraceSchema[];
	nodeLink: NodeLink | null;
	aliasStates: { [alias: string]: TestRunNodeState };
	aliasErrorMessages: { [alias: string]: string };
	nodeStates: { [blockId: string]: TestRunNodeState };
	nodeErrorMessages: { [blockId: string]: string };
	aliasDecisions: { [alias: string]: TestRunNodeDecision };
	nodeDecisions: { [blockId: string]: TestRunNodeDecision };
	displayedNodeStates: { [blockId: string]: TestRunNodeState };
	startedSessionId: number | null;
	finishedSessionId: number | null;
	statusGeneration: number;
	prepareGeneration: number;
	productionGeneration: number;
	formRenderRevision: number;
	isLoadingProductionValues: boolean;
	productionSnapshot: ProductionValuesSnapshot | null;
};

const productionGenerations: WeakMap<TestRunState, number> = new WeakMap();

function nextProductionGeneration(store: TestRunState): number
{
	const rawStore = toRaw(store);
	const generation = Math.max(store.productionGeneration, productionGenerations.get(rawStore) ?? 0) + 1;
	productionGenerations.set(rawStore, generation);

	return generation;
}

const DIALOG_HANDLED_CODES: string[] = Object.values(TestRunErrorCode);

/** Refusals of a repeat the form of the node answers: the user corrects the data and starts it anew. */
const REOPEN_FORM_CODES: Set<string> = new Set([
	TestRunErrorCode.invalidValues,
	TestRunErrorCode.documentNotFound,
	TestRunErrorCode.documentSourceUnavailable,
	TestRunErrorCode.draftChanged,
	TestRunErrorCode.triggerNotSupported,
	TestRunErrorCode.planChanged,
]);

type RepeatResult = {
	started: boolean;
	reopenBlockId: string | null;
};

/**
 * A refusal the dialog answers itself travels on to the caller; every other one is told by a toast and
 * the caller is left with nothing but an empty answer.
 */
function reportOrRethrow(error: ApiError): void
{
	if (DIALOG_HANDLED_CODES.includes(getErrorCode(error)))
	{
		throw error;
	}

	handleResponseError(error);
}

function nodeEventOf(trace: DebugTraceSchema): string | null
{
	if (trace.type !== DEBUG_TRACE_TYPES.LOG)
	{
		return null;
	}

	const eventCode = trace.context?.event_code;

	return Type.isStringFilled(eventCode) ? eventCode : (NODE_EVENT_BY_TRACE_KEY[trace.key] ?? null);
}

function isDecisionOf(trace: DebugTraceSchema, decision: string): boolean
{
	return trace.context?.decision === decision || trace.context?.result === decision;
}

function isPinDecision(trace: DebugTraceSchema): boolean
{
	return isDecisionOf(trace, PIN_DECISION);
}

/** A node run on test data runs anyway: its decision neither skips it nor changes its state. */
function isSubstituteDecision(trace: DebugTraceSchema): boolean
{
	return isDecisionOf(trace, TEST_RUN_DECISIONS.SUBSTITUTED);
}

function isSkipEvent(trace: DebugTraceSchema): boolean
{
	const event = nodeEventOf(trace);

	return event === TEST_RUN_NODE_EVENTS.SKIP
		|| (event === TEST_RUN_NODE_EVENTS.TEST_RUN_DECISION && !isSubstituteDecision(trace))
	;
}

export function testRunDecisionOf(trace: DebugTraceSchema): TestRunNodeDecision | null
{
	if (nodeEventOf(trace) !== TEST_RUN_NODE_EVENTS.TEST_RUN_DECISION || !Type.isPlainObject(trace.context))
	{
		return null;
	}

	const { reason_code: reasonCode, port, intent } = trace.context;
	let decision = TEST_RUN_DECISIONS.SKIPPED;
	if (isSubstituteDecision(trace))
	{
		decision = TEST_RUN_DECISIONS.SUBSTITUTED;
	}
	else if (isPinDecision(trace))
	{
		decision = TEST_RUN_DECISIONS.PINNED;
	}

	return {
		decision,
		reasonCode: Type.isStringFilled(reasonCode) ? reasonCode : null,
		port: Number.isInteger(port) && port >= 0 ? port : null,
		intent: Type.isPlainObject(intent) ? intent : null,
	};
}

function outcomeStateOf(result: ?string): TestRunNodeState
{
	switch (result)
	{
		case TEST_RUN_NODE_RESULTS.SUCCEEDED:
			return TEST_RUN_NODE_STATES.PASSED;
		case TEST_RUN_NODE_RESULTS.FAULTED:
			return TEST_RUN_NODE_STATES.ERROR;
		default:
			return TEST_RUN_NODE_STATES.NEUTRAL;
	}
}

function nodeStateOf(trace: DebugTraceSchema): TestRunNodeState | null
{
	if (trace.type === DEBUG_TRACE_TYPES.ERROR)
	{
		return TEST_RUN_NODE_STATES.ERROR;
	}

	switch (nodeEventOf(trace))
	{
		case TEST_RUN_NODE_EVENTS.START:
			return trace.key === NODE_START_KEY ? TEST_RUN_NODE_STATES.RUNNING : null;
		case TEST_RUN_NODE_EVENTS.OUTCOME:
			return trace.key === NODE_OUTCOME_KEY ? outcomeStateOf(trace.context?.result) : null;
		case TEST_RUN_NODE_EVENTS.SKIP:
			return TEST_RUN_NODE_STATES.SKIPPED;
		case TEST_RUN_NODE_EVENTS.TEST_RUN_DECISION:
			if (isSubstituteDecision(trace))
			{
				return null;
			}

			return isPinDecision(trace) ? TEST_RUN_NODE_STATES.PINNED : TEST_RUN_NODE_STATES.SKIPPED;
		default:
			return null;
	}
}

/**
 * A start and a skip begin a new attempt of the node. An error of the current attempt outlives every close
 * of it, a successful one included: only the next attempt clears it.
 */
function opensAttempt(trace: DebugTraceSchema, state: TestRunNodeState): boolean
{
	return state === TEST_RUN_NODE_STATES.RUNNING || isSkipEvent(trace);
}

/**
 * An error outlives every close of its attempt; a skip and a pin outlive the close that follows them,
 * an error excepted.
 */
function isKeptByCurrent(state: TestRunNodeState, currentState: TestRunNodeState | void): boolean
{
	const isDecided = currentState === TEST_RUN_NODE_STATES.SKIPPED || currentState === TEST_RUN_NODE_STATES.PINNED;

	return currentState === TEST_RUN_NODE_STATES.ERROR || (isDecided && state !== TEST_RUN_NODE_STATES.ERROR);
}

function lastRunOf(run: ActiveRun | StartedRun | null): LastRun | null
{
	return run?.summary ? { sessionId: run.sessionId, blockId: run.blockId ?? '', summary: run.summary } : null;
}

/** The run of the latest session wins, the first one of a tie. */
function latestRun(...runs: Array<LastRun | null>): LastRun | null
{
	return runs.reduce((latest: LastRun | null, run: LastRun | null): LastRun | null => (
		run !== null && (latest === null || run.sessionId > latest.sessionId) ? run : latest
	), null);
}

const nodeStateDisplays: WeakMap<Object, NodeStateDisplay> = new WeakMap();

function nodeStateDisplayOf(store: Object, onChange: (states: Object) => void): NodeStateDisplay
{
	if (!nodeStateDisplays.has(store))
	{
		nodeStateDisplays.set(store, new NodeStateDisplay(onChange));
	}

	return nodeStateDisplays.get(store);
}

function currentTemplateId(): number
{
	return useDiagramStore().templateId;
}

/**
 * The root of the template and the inner nodes of a complex node run too, but have no block of their own
 * to mark: a slot of the animation queue spent on them plays nothing. A diagram not loaded yet marks
 * nothing anyway, so it keeps every change.
 */
function shownOnCanvas(changes: NodeStateChange[]): NodeStateChange[]
{
	const blockIds = new Set(useDiagramStore().blocks.map((block) => block.id));

	return blockIds.size === 0 ? changes : changes.filter(({ blockId }) => blockIds.has(blockId));
}

function isOnCanvas(blockId: string): boolean
{
	return useDiagramStore().blocks.some((block) => block.id === blockId);
}

export const useTestRunStore = defineStore('bizprocdesigner-editor-test-run', {
	state: (): TestRunState => ({
		activeRun: null,
		savedRun: null,
		lastRun: null,
		statusTemplateId: null,
		form: null,
		isStarting: false,
		isSkippingWait: false,
		answeringTaskIds: [],
		inFlightAnswerTaskIds: [],
		dialogBlockId: null,
		repeatRefusal: null,
		traces: [],
		nodeLink: null,
		aliasStates: {},
		aliasErrorMessages: {},
		nodeStates: {},
		nodeErrorMessages: {},
		aliasDecisions: {},
		nodeDecisions: {},
		displayedNodeStates: {},
		startedSessionId: null,
		finishedSessionId: null,
		statusGeneration: 0,
		prepareGeneration: 0,
		productionGeneration: 0,
		formRenderRevision: 0,
		isLoadingProductionValues: false,
		productionSnapshot: null,
	}),
	getters: {
		isDialogOpen(state): boolean
		{
			return state.dialogBlockId !== null;
		},

		tracedSessionId(state): number | null
		{
			return state.activeRun?.sessionId ?? state.finishedSessionId;
		},

		canSkipWait(state): boolean
		{
			return (state.activeRun?.waitingBlockIds ?? []).length > 0 && !state.isSkippingWait;
		},

		pendingTasks(state): PendingTask[]
		{
			return state.activeRun?.pendingTasks ?? [];
		},

		isTaskAnswering(state): (taskId: number) => boolean
		{
			return (taskId) => state.answeringTaskIds.includes(taskId);
		},

		isProtectedRun(state): boolean
		{
			return state.nodeLink?.isProtected === true;
		},

		/**
		 * The canvas shows the version a protected run went on: the same draft and, when the canvas knows it, the
		 * same revision, no local changes, and the fingerprint of the draft confirmed by the server for this very
		 * load or save of the canvas. Without the edit lock the draft is saved in place under the same revision,
		 * and only the confirmation tells such a save apart. Anything less cannot prove an alias is the block
		 * it names.
		 */
		isRunVersionShown(state): boolean
		{
			const snapshot = state.nodeLink?.snapshot ?? null;
			if (snapshot === null)
			{
				return false;
			}

			const diagram = useDiagramStore();
			const runVersion = Type.isStringFilled(snapshot.versionFingerprint)
				? snapshot.versionFingerprint
				: snapshot.templateFingerprint
			;

			return state.nodeLink.canvasGeneration === diagram.testRunCanvasGeneration
				&& snapshot.draftId === diagram.draftId
				&& (diagram.draftRevision <= 0 || snapshot.draftRevision === diagram.draftRevision)
				&& Type.isStringFilled(runVersion)
				&& runVersion === snapshot.currentTemplateFingerprint
				&& diagram.hasUnchangedTestRunCanvas
			;
		},

		/** The canvas has been loaded or saved since the server last confirmed the version of the run. */
		needsRunVersionCheck(state): boolean
		{
			return state.nodeLink?.isProtected === true
				&& state.nodeLink.snapshot !== null
				&& state.nodeLink.canvasGeneration !== useDiagramStore().testRunCanvasGeneration
			;
		},

		canShowNodeStates(): boolean
		{
			return !this.isProtectedRun || this.isRunVersionShown;
		},

		decisionOfNode(state): (blockId: string) => TestRunNodeDecision | null
		{
			return (blockId) => (Object.hasOwn(state.nodeDecisions, blockId) ? state.nodeDecisions[blockId] : null);
		},

		decisionOfAlias(state): (alias: string) => TestRunNodeDecision | null
		{
			return (alias) => (Object.hasOwn(state.aliasDecisions, alias) ? state.aliasDecisions[alias] : null);
		},
	},
	actions: {
		/**
		 * The link is declared once per traced session, the answer for a session left behind is dropped.
		 * The states read before it are carried over to the blocks at once, without an animation.
		 */
		setNodeLink(
			sessionId: number,
			isProtected: boolean,
			snapshot: TestRunNodeSnapshot | null = null,
			canvasGeneration: number | null = useDiagramStore().testRunCanvasGeneration,
		): void
		{
			if (sessionId !== this.tracedSessionId)
			{
				return;
			}

			this.nodeLink = { sessionId, isProtected, snapshot: isProtected ? snapshot : null, canvasGeneration };
			this.projectAliasStates();
		},

		/**
		 * The answer of the server about the draft as it was at the given generation of the canvas. The map of the
		 * run never changes, only the current fingerprint is taken; a snapshot that can no longer be read confirms
		 * nothing.
		 */
		confirmRunVersion(
			sessionId: number,
			snapshot: TestRunNodeSnapshot | null,
			canvasGeneration: number | null,
		): void
		{
			const link = this.nodeLink;
			if (link?.sessionId !== sessionId || link.snapshot === null)
			{
				return;
			}

			const currentTemplateFingerprint = snapshot?.currentTemplateFingerprint ?? null;
			this.nodeLink = { ...link, snapshot: { ...link.snapshot, currentTemplateFingerprint }, canvasGeneration };
		},

		/** The block of the canvas a node of the trace is, by the name the trace gives it. */
		blockIdOf(alias: string): string | null
		{
			if (!this.isProtectedRun)
			{
				return alias;
			}

			const nodes = this.nodeLink.snapshot?.nodes ?? {};
			const blockId = Object.hasOwn(nodes, alias) ? nodes[alias]?.blockId : null;
			if (!Type.isStringFilled(blockId))
			{
				return null;
			}

			const isUnique = Object.values(nodes).filter((node) => node?.blockId === blockId).length === 1;

			return isUnique ? blockId : null;
		},

		projectAliasStates(): void
		{
			const nodeStates = {};
			const nodeErrorMessages = {};
			const nodeDecisions = {};
			Object.entries(this.aliasDecisions).forEach(([alias, decision]) => {
				const blockId = this.blockIdOf(alias);
				if (blockId !== null)
				{
					nodeDecisions[blockId] = decision;
				}
			});
			Object.entries(this.aliasStates).forEach(([alias, state]) => {
				const blockId = this.blockIdOf(alias);
				if (blockId === null)
				{
					return;
				}

				nodeStates[blockId] = state;
				if (Object.hasOwn(this.aliasErrorMessages, alias))
				{
					nodeErrorMessages[blockId] = this.aliasErrorMessages[alias];
				}
			});

			this.nodeStates = nodeStates;
			this.nodeErrorMessages = nodeErrorMessages;
			this.nodeDecisions = nodeDecisions;
			this.traces = this.labelTraces(this.traces);

			const display = this.nodeStateDisplay();
			display.reset();
			display.apply(
				shownOnCanvas(Object.entries(nodeStates).map(([blockId, state]) => ({ blockId, state }))),
				false,
			);
			display.settle();
		},

		labelTraces(traces: DebugTraceSchema[]): DebugTraceSchema[]
		{
			return this.isProtectedRun ? projectTraceLabels(traces, this.nodeLink.snapshot) : traces;
		},

		/**
		 * The states and the decisions are kept by the name of the node in the trace, and the canvas gets them
		 * through the block that name is proven to be. A decision outlives the tail of the journal.
		 */
		appendTraces(traces: DebugTraceSchema[]): void
		{
			const aliasStates = { ...this.aliasStates };
			const aliasErrorMessages = { ...this.aliasErrorMessages };
			const nodeStates = { ...this.nodeStates };
			const nodeErrorMessages = { ...this.nodeErrorMessages };
			const aliasDecisions = { ...this.aliasDecisions };
			const nodeDecisions = { ...this.nodeDecisions };
			const changes: NodeStateChange[] = [];
			traces.forEach((trace: DebugTraceSchema) => {
				const alias = trace.context?.name;
				if (!Type.isStringFilled(alias))
				{
					return;
				}

				const decision = testRunDecisionOf(trace);
				if (decision !== null)
				{
					aliasDecisions[alias] = decision;
					const decidedBlockId = this.blockIdOf(alias);
					if (decidedBlockId !== null)
					{
						nodeDecisions[decidedBlockId] = decision;
					}
				}
				else if (nodeEventOf(trace) === TEST_RUN_NODE_EVENTS.SKIP)
				{
					delete aliasDecisions[alias];
					const skippedBlockId = this.blockIdOf(alias);
					if (skippedBlockId !== null)
					{
						delete nodeDecisions[skippedBlockId];
					}
				}

				const state = nodeStateOf(trace);
				if (state === null)
				{
					return;
				}

				const isNewAttempt = opensAttempt(trace, state);
				if (!isNewAttempt && isKeptByCurrent(state, aliasStates[alias]))
				{
					return;
				}

				if (isNewAttempt)
				{
					delete aliasErrorMessages[alias];
				}

				const errorMessage = errorMessageOf(trace);
				if (errorMessage !== null && !Object.hasOwn(aliasErrorMessages, alias))
				{
					aliasErrorMessages[alias] = errorMessage;
				}

				aliasStates[alias] = state;
				const blockId = this.blockIdOf(alias);
				if (blockId === null)
				{
					return;
				}

				nodeStates[blockId] = state;
				delete nodeErrorMessages[blockId];
				if (Object.hasOwn(aliasErrorMessages, alias))
				{
					nodeErrorMessages[blockId] = aliasErrorMessages[alias];
				}

				changes.push({ blockId, state, skipped: isSkipEvent(trace) });
			});

			this.aliasStates = aliasStates;
			this.aliasErrorMessages = aliasErrorMessages;
			this.nodeStates = nodeStates;
			this.nodeErrorMessages = nodeErrorMessages;
			this.aliasDecisions = aliasDecisions;
			this.nodeDecisions = nodeDecisions;
			this.traces = [...this.traces, ...this.labelTraces(traces)].slice(-MAX_KEPT_TRACES);

			const isStartedHere = this.startedSessionId !== null && this.tracedSessionId === this.startedSessionId;
			this.nodeStateDisplay().apply(shownOnCanvas(changes), isStartedHere);
		},

		clearTraces(): void
		{
			this.traces = [];
			this.nodeLink = null;
			this.aliasStates = {};
			this.aliasErrorMessages = {};
			this.nodeStates = {};
			this.nodeErrorMessages = {};
			this.aliasDecisions = {};
			this.nodeDecisions = {};
			this.nodeStateDisplay().reset();
		},

		nodeStateDisplay(): NodeStateDisplay
		{
			// installed into an app, pinia calls each action on a new proxy of the store
			return nodeStateDisplayOf(toRaw(this), (states) => {
				this.displayedNodeStates = states;
			});
		},

		settleNodeStateDisplay(): void
		{
			this.nodeStateDisplay().settle();
		},

		/**
		 * The one entrance to the dialog of the run: the menu item names the node here and the dialog
		 * mounts on this state. Neither side imports the other, so the item works before the dialog
		 * exists and stays untouched when it appears.
		 */
		openDialog(blockId: string): void
		{
			if (blockId === this.dialogBlockId)
			{
				return;
			}

			this.invalidateProductionFill();
			this.dialogBlockId = blockId;
			this.form = null;
			this.productionSnapshot = null;
		},

		closeDialog(): void
		{
			this.invalidateProductionFill();
			this.dialogBlockId = null;
			this.form = null;
			this.repeatRefusal = null;
			this.productionSnapshot = null;
		},

		invalidateProductionFill(): void
		{
			this.productionGeneration = nextProductionGeneration(this);
			this.isLoadingProductionValues = false;
		},

		async loadProductionValues(): Promise<ProductionValuesResponse | null>
		{
			this.invalidateProductionFill();
			const generation = this.productionGeneration;
			const form = this.form;
			if (form === null || this.dialogBlockId !== form.trigger.blockId || currentTemplateId() <= 0)
			{
				return null;
			}

			const request = {
				templateId: currentTemplateId(),
				blockId: form.trigger.blockId,
				draftId: form.draftId,
				draftRevision: form.draftRevision,
			};
			const diagramDraftRevision = useDiagramStore().draftRevision;
			const isCurrent = (): boolean => (
				generation === this.productionGeneration
				&& request.templateId === currentTemplateId()
				&& request.blockId === this.dialogBlockId
				&& request.blockId === this.form?.trigger.blockId
				&& request.draftId === this.form?.draftId
				&& request.draftRevision === this.form?.draftRevision
				&& request.draftId === useDiagramStore().draftId
				&& diagramDraftRevision === useDiagramStore().draftRevision
			);
			if (!isCurrent())
			{
				return null;
			}

			this.isLoadingProductionValues = true;
			try
			{
				const response = await testRunApi.productionValues(request);

				return isCurrent() ? response : null;
			}
			catch (error)
			{
				if (isCurrent())
				{
					reportOrRethrow(error);
				}

				return null;
			}
			finally
			{
				if (generation === this.productionGeneration)
				{
					this.isLoadingProductionValues = false;
				}
			}
		},

		applyProductionForm(form: RunForm, snapshot: ProductionValuesSnapshot | null): void
		{
			this.$patch({ form, productionSnapshot: snapshot, formRenderRevision: this.formRenderRevision + 1 });
		},

		/** The refusal of the repeat the form of the node was reopened for, handed out once. */
		takeRepeatRefusal(blockId: string): ApiError | null
		{
			const refusal = this.repeatRefusal?.blockId === blockId ? this.repeatRefusal.error : null;
			this.repeatRefusal = null;

			return refusal;
		},

		/**
		 * Only the status requested last may apply, and only while its context is still current:
		 * a start or a finish in between makes the answer stale.
		 */
		async loadStatus(isContextCurrent: () => boolean = () => true): Promise<void>
		{
			this.statusGeneration += 1;
			const generation = this.statusGeneration;
			const templateId = currentTemplateId();
			const isCurrent = (): boolean => (
				generation === this.statusGeneration
				&& templateId === currentTemplateId()
				&& isContextCurrent()
			);

			if (templateId <= 0 || !isCurrent())
			{
				return;
			}

			this.switchTemplate(templateId);
			const nodeSettingsStore = useNodeSettingsStore();
			const pinnedRevision = nodeSettingsStore.pinnedRevision;

			try
			{
				const status = await testRunApi.status({ templateId });
				const { activeRun, savedRun, lastRun, settingsPinnedActivities } = status;
				if (!isCurrent())
				{
					return;
				}

				nodeSettingsStore.applyPinnedActivities(settingsPinnedActivities, pinnedRevision);

				const previousRun = this.activeRun;
				const previousSessionId = previousRun?.sessionId ?? null;
				const previousTracedSessionId = this.tracedSessionId;

				this.activeRun = activeRun ?? null;
				this.savedRun = savedRun ?? null;
				this.isSkippingWait = false;
				this.answeringTaskIds = this.answeringTaskIds.filter(
					(taskId) => this.inFlightAnswerTaskIds.includes(taskId),
				);

				const sessionId = this.activeRun?.sessionId ?? null;
				const isEnded = previousSessionId !== null && sessionId !== previousSessionId;
				this.lastRun = latestRun(lastRun ?? null, isEnded ? lastRunOf(previousRun) : null, this.lastRun);
				if (sessionId !== previousSessionId)
				{
					// A run began or ended: the snapshot of the last run values is outdated.
					useNodeDataInspectorStore().resetLastValues();
				}

				if (sessionId === null)
				{
					this.finishedSessionId = previousSessionId ?? this.finishedSessionId;
				}
				else if (sessionId !== previousTracedSessionId)
				{
					this.finishedSessionId = null;
					this.clearTraces();
				}
			}
			catch (error)
			{
				if (isCurrent())
				{
					handleResponseError(error);
				}
			}
		},

		/** Everything the store keeps of a template is private to it and goes with a switch to another one. */
		switchTemplate(templateId: number): void
		{
			const isSwitched = this.statusTemplateId !== null && this.statusTemplateId !== templateId;
			this.statusTemplateId = templateId;
			if (!isSwitched)
			{
				return;
			}

			this.closeDialog();
			this.activeRun = null;
			this.answeringTaskIds = [];
			this.inFlightAnswerTaskIds = [];
			this.savedRun = null;
			this.lastRun = null;
			this.startedSessionId = null;
			this.finishedSessionId = null;
			this.clearTraces();
			useNodeDataInspectorStore().resetLastValues();
		},

		/**
		 * The form is kept only for the node the dialog is still open on and only from the request made last:
		 * any other answer goes to the caller alone. `keepInput` carries what the user entered over to the form.
		 */
		async prepare(blockId: string, keepInput: ?(form: RunForm) => RunForm = null): Promise<RunForm | null>
		{
			const request = () => testRunApi.prepare({ templateId: currentTemplateId(), blockId });

			return this.prepareForm(blockId, request, keepInput);
		},

		/** The form of the saved run with the fresh plan: the repeat goes only once it is confirmed. */
		async prepareRepeat(blockId: string): Promise<RunForm | null>
		{
			return this.prepareForm(blockId, () => testRunApi.prepareRepeat({ templateId: currentTemplateId() }));
		},

		async prepareForm(
			blockId: string,
			request: () => Promise<{ form: RunForm }>,
			keepInput: ?(form: RunForm) => RunForm = null,
		): Promise<RunForm | null>
		{
			this.prepareGeneration += 1;
			const generation = this.prepareGeneration;
			const templateId = currentTemplateId();
			const isCurrent = (): boolean => (
				generation === this.prepareGeneration
				&& templateId === currentTemplateId()
				&& blockId === this.dialogBlockId
			);

			try
			{
				const { form } = await request();
				const keptForm = keepInput === null ? form : keepInput(form);
				if (isCurrent())
				{
					this.$patch({
						form: keptForm,
						formRenderRevision: this.formRenderRevision + (keepInput === null ? 0 : 1),
					});
				}

				return keptForm;
			}
			catch (error)
			{
				if (isCurrent())
				{
					this.form = null;
				}

				reportOrRethrow(error);

				return null;
			}
		},

		async start(payload: StartTestRunPayload): Promise<StartedRun | null>
		{
			try
			{
				return await this.launch(() => testRunApi.start({ templateId: currentTemplateId(), ...payload }));
			}
			catch (error)
			{
				reportOrRethrow(error);

				return null;
			}
		},

		/**
		 * The saved run goes again on the scheme on the screen, so the draft is saved first, as the dialog
		 * does it. A refusal the form answers names the node to open it on, while the node is still there.
		 * Only the plan confirmed in the dialog carries its token, and that plan was read from the draft
		 * the dialog has just saved: one more save would bump the revision the token holds.
		 */
		async repeat(planToken: string | null = null): Promise<RepeatResult>
		{
			const blockId = this.savedRun?.blockId ?? null;
			if (blockId === null || (planToken === null && !await useDiagramStore().saveDraftWithStatus()))
			{
				return { started: false, reopenBlockId: null };
			}

			try
			{
				const templateId = currentTemplateId();
				const params = planToken === null ? { templateId } : { templateId, planToken };
				await this.launch(() => testRunApi.repeat(params));

				return { started: true, reopenBlockId: null };
			}
			catch (error)
			{
				if (REOPEN_FORM_CODES.has(getErrorCode(error)) && isOnCanvas(blockId))
				{
					this.repeatRefusal = { blockId, error };

					return { started: false, reopenBlockId: blockId };
				}

				handleResponseError(error);

				return { started: false, reopenBlockId: null };
			}
		},

		/** The common path of a start and a repeat; a refusal travels on to the caller. */
		async launch(request: () => Promise<StartedRun>): Promise<StartedRun>
		{
			// The test run and the diagnostics of a production run never share the canvas.
			useRunDiagnosticsStore().exit();
			this.statusGeneration += 1;
			this.isStarting = true;

			try
			{
				const startedRun = await request();
				this.startedSessionId = startedRun?.sessionId ?? null;
				// The summary of the run is owned by the server: the answer of the start carries neither
				// the node nor the time of it, and a reload of the editor reads exactly this.
				await this.loadStatus();

				const isOverByStart = this.activeRun === null && this.startedSessionId !== null;
				if (isOverByStart)
				{
					this.lastRun = latestRun(this.lastRun, lastRunOf(startedRun));
				}

				if (isOverByStart && this.finishedSessionId !== this.startedSessionId)
				{
					// A run that is over by its start leaves no change of the session for loadStatus to see.
					useNodeDataInspectorStore().resetLastValues();
					this.clearTraces();
					this.finishedSessionId = this.startedSessionId;
				}

				return startedRun;
			}
			catch (error)
			{
				this.showFailedStartSession(error);

				throw error;
			}
			finally
			{
				this.isStarting = false;
			}
		},

		/** A start that failed keeps the trace of its error in its session, traced like a run over by its start. */
		showFailedStartSession(error: ApiError): void
		{
			const sessionId = getErrorCustomData(error)?.sessionId;
			if (getErrorCode(error) !== TestRunErrorCode.startFailed || !Number.isInteger(sessionId) || sessionId <= 0)
			{
				return;
			}

			this.clearTraces();
			this.startedSessionId = sessionId;
			this.finishedSessionId = sessionId;
		},

		async finish(expectedSessionId: number): Promise<boolean>
		{
			if (this.activeRun === null || this.activeRun.sessionId !== expectedSessionId)
			{
				return false;
			}

			this.statusGeneration += 1;

			try
			{
				await testRunApi.finish({ sessionId: expectedSessionId });
				useNodeDataInspectorStore().resetLastValues();
				this.statusGeneration += 1;
				if (this.activeRun?.sessionId === expectedSessionId)
				{
					this.lastRun = latestRun(lastRunOf(this.activeRun), this.lastRun);
					this.activeRun = null;
					this.answeringTaskIds = [];
					this.inFlightAnswerTaskIds = [];
					this.finishedSessionId = null;
					this.clearTraces();
				}

				return true;
			}
			catch (error)
			{
				handleResponseError(error);

				return false;
			}
		},

		/** The button stays disabled until the next status tells whether the process still waits. */
		async skipWait(expectedSessionId: number): Promise<boolean>
		{
			if (this.activeRun?.sessionId !== expectedSessionId || !this.canSkipWait)
			{
				return false;
			}

			this.isSkippingWait = true;
			this.statusGeneration += 1;

			try
			{
				await testRunApi.skipWait({ sessionId: expectedSessionId });
				this.statusGeneration += 1;

				return true;
			}
			catch (error)
			{
				handleResponseError(error);

				return false;
			}
		},

		/**
		 * The owner answers his own inline task by one of its buttons, the way the list of his processes does.
		 * Only this task stays blocked, whatever the answer, until the next status tells whether it still waits.
		 */
		async answerTask(expectedSessionId: number, taskId: number, button: PendingTaskButton): Promise<boolean>
		{
			const task = this.pendingTasks.find((pendingTask) => pendingTask.taskId === taskId);
			const isOwnButton = task?.isOwnTask === true
				&& task.isInline
				&& task.buttons.some(({ NAME, VALUE }) => NAME === button.NAME && VALUE === button.VALUE)
			;
			if (this.activeRun?.sessionId !== expectedSessionId || !isOwnButton || this.isTaskAnswering(taskId))
			{
				return false;
			}

			this.answeringTaskIds = [...this.answeringTaskIds, taskId];
			this.inFlightAnswerTaskIds = [...this.inFlightAnswerTaskIds, taskId];
			this.statusGeneration += 1;

			try
			{
				await testRunApi.answerTask({
					sessionId: expectedSessionId,
					taskId,
					taskRequest: { [button.NAME]: button.VALUE },
				});
				this.statusGeneration += 1;

				return true;
			}
			catch (error)
			{
				handleResponseError(error);

				return false;
			}
			finally
			{
				this.inFlightAnswerTaskIds = this.inFlightAnswerTaskIds.filter((id) => id !== taskId);
			}
		},
	},
});
