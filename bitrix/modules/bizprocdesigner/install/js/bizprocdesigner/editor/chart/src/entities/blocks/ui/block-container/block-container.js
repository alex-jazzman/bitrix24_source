import { Loc, Type } from 'main.core';
import { FocusNavigator } from 'ui.a11y';
import { computed, nextTick, onBeforeUnmount, ref, toValue, watch, type ComputedRef, type Ref } from 'ui.vue3';
import { useBlockDiagram, useContextMenu } from 'bizprocdesigner.block-diagram';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { Popup } from 'ui.vue3.components.popup';
import { BLOCK_COLOR_NAMES } from '../../constants';
import { BX_FLAG_NO } from '../../../../shared/constants';
import { canvasFocusReturnForEvent } from '../../../../shared/utils/canvas-action-focus';
import { getKeyboardMenuOptions } from '../../../../shared/utils/keyboard-menu';
import {
	AGENT_HIGHLIGHT_ANIMATED_MODIFIER_CLASS,
	AGENT_HIGHLIGHT_MODIFIER_CLASS,
} from '../../../ai-assistant/constants';
import { useAgentHighlightStore } from '../../../ai-assistant/stores/agent-highlight-store';
import { AgentGlow } from '../../../ai-assistant/ui/agent-glow/agent-glow';
import {
	RUN_DIAGNOSTICS_STATE_MARKERS,
	RUN_DIAGNOSTICS_STOP_POINT_MARKER,
	useRunDiagnosticsStore,
	type RunDiagnosticsStateMarker,
	type RunNodeState,
} from '../../../run-diagnostics';
import {
	TEST_RUN_DECISIONS,
	TEST_RUN_NODE_STATES,
	TestRunIntent,
	blockPortTitleOf,
	useTestRunStore,
	type TestRunNodeDecision,
} from '../../../test-run';
import { NodeDiagnosticsPopup } from '../../../../features/run-diagnostics/ui/node-diagnostics-popup';
import { TestRunPinBadge } from './test-run-pin-badge';
// eslint-disable-next-line no-unused-vars
import type { MenuItemOptions } from 'ui.vue3.components.menu';

import './block-container.css';

type TestRunStateMarker = {
	icon: string;
	label: string;
	modifier: string;
	hint: HintParams | null;
	intentLabel: string | null;
};

type RunDiagnosticsMarker = {
	icon: string;
	label: string;
	modifier: string;
};

type RunDiagnosticsMarkerState = {
	runDiagnosticsNodeState: ComputedRef<RunNodeState | null>;
	runDiagnosticsMarker: ComputedRef<RunDiagnosticsMarker | null>;
	runDiagnosticsStopPoint: ComputedRef<RunDiagnosticsMarker | null>;
	runDiagnosticsDetails: ComputedRef<Object | null>;
	runDiagnosticsWorkflowId: ComputedRef<string>;
	runDiagnosticsOpenLabel: ComputedRef<string>;
};

type RunDiagnosticsPopupState = {
	isRunDiagnosticsPopupShown: Ref<boolean>;
	runDiagnosticsMarkerButton: Ref<HTMLElement | null>;
	runDiagnosticsPopup: Ref<Object | null>;
	runDiagnosticsPopupOptions: ComputedRef<Object>;
	toggleRunDiagnosticsPopup: () => void;
	onRunDiagnosticsPopupClose: () => void;
};

type IntentTrigger = 'marker' | 'testData';

type IntentOpenMode = 'hover' | 'activate';

type TestRunMarkerState = {
	testRunNodeState: ComputedRef<string | null>;
	testRunIntentDecision: ComputedRef<TestRunNodeDecision | null>;
	testRunStateMarker: ComputedRef<TestRunStateMarker | null>;
	hasTestDataBadge: ComputedRef<boolean>;
	intentErrorMessage: ComputedRef<string>;
	intentPortTitle: ComputedRef<string>;
};

type IntentPopupState = {
	intentTrigger: Ref<IntentTrigger | null>;
	intentPopup: Ref<Object | null>;
	markerButton: Ref<HTMLElement | null>;
	testDataButton: Ref<HTMLElement | null>;
	isIntentShown: ComputedRef<boolean>;
	intentPopupOptions: ComputedRef<Object>;
	...IntentTriggerHandlers;
	cancelIntentClose: () => void;
	scheduleIntentClose: () => void;
	onIntentPopupClose: () => void;
};

type IntentPopupControl = {
	open: (trigger: IntentTrigger, mode: IntentOpenMode) => void;
	close: () => void;
	openTrigger: () => IntentTrigger | null;
	isActivated: () => boolean;
	isUnmounted: () => boolean;
};

type IntentTriggerHandlers = {
	hoverIntent: (trigger: IntentTrigger) => void;
	toggleIntent: (trigger: IntentTrigger) => void;
};

type BlockContainerSetup = {
	...TestRunMarkerState;
	...RunDiagnosticsMarkerState;
	...RunDiagnosticsPopupState;
	...IntentPopupState;
	blockContainerClassNames: { [string]: boolean };
	blockContainerStyle: { [string]: string };
};

const BLOCK_CONTAINER_CLASS_NAMES = {
	base: 'editor-chart-block-container',
	highlighted: '--highlighted',
	testRunRunning: '--test-run-running',
	deactivated: '--deactivated',
	stopPoint: RUN_DIAGNOSTICS_STOP_POINT_MARKER.modifier,
	hoverable: '--hoverable',
	aiHighlighted: AGENT_HIGHLIGHT_MODIFIER_CLASS,
	aiHighlightAnimated: AGENT_HIGHLIGHT_ANIMATED_MODIFIER_CLASS,
	[BLOCK_COLOR_NAMES.WHITE]: '--white',
	[BLOCK_COLOR_NAMES.ORANGE]: '--orange',
	[BLOCK_COLOR_NAMES.BLUE]: '--blue',
};

const TEST_RUN_ERROR_BORDER_COLOR = 'var(--ui-color-accent-main-alert)';

const TEST_RUN_STATE_MARKERS = Object.freeze({
	[TEST_RUN_NODE_STATES.RUNNING]: {
		icon: Outline.HOURGLASS,
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_RUNNING',
		modifier: '--running',
	},
	[TEST_RUN_NODE_STATES.PASSED]: {
		icon: Outline.CIRCLE_CHECK,
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_PASSED',
		modifier: '--passed',
	},
	[TEST_RUN_NODE_STATES.ERROR]: {
		icon: Outline.ALERT,
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_ERROR',
		modifier: '--error',
	},
	[TEST_RUN_NODE_STATES.SKIPPED]: {
		icon: Outline.CIRCLE_MINUS,
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_SKIPPED_ARIA',
		modifier: '--skipped',
	},
	[TEST_RUN_NODE_STATES.PINNED]: {
		icon: Outline.PIN,
		phrase: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_PINNED_ARIA',
		modifier: '--pinned',
	},
});

const INTENT_MARKER_STATES = new Set([TEST_RUN_NODE_STATES.SKIPPED, TEST_RUN_NODE_STATES.PINNED]);

const INTENT_HOVER_CLOSE_DELAY_MS = 200;

const INTENT_OPEN_MODES = Object.freeze({
	HOVER: 'hover',
	ACTIVATE: 'activate',
});

const OUTPUT_PORT_ID_PREFIX = 'o';

function testRunErrorHintOf(nodeState: string | null, errorMessage: ?string): HintParams | null
{
	if (nodeState !== TEST_RUN_NODE_STATES.ERROR || !Type.isStringFilled(errorMessage))
	{
		return null;
	}

	return { text: errorMessage };
}

function intentLabelOf(
	nodeState: string | null,
	decision: TestRunNodeDecision | null,
	stateLabel: string,
): string | null
{
	if (decision === null)
	{
		return null;
	}

	if (INTENT_MARKER_STATES.has(nodeState))
	{
		return Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_INTENT_OPEN_ARIA', { '#STATE#': stateLabel }) ?? '';
	}

	if (nodeState === TEST_RUN_NODE_STATES.ERROR && decision.decision === TEST_RUN_DECISIONS.SUBSTITUTED)
	{
		return Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_ERROR_INTENT_OPEN_ARIA') ?? '';
	}

	return null;
}

function useTestRunMarker(props: { block: Object | null }): TestRunMarkerState
{
	const testRunStore = useTestRunStore();
	const runDiagnosticsStore = useRunDiagnosticsStore();

	const testRunNodeState = computed((): string | null => {
		if (runDiagnosticsStore.isActive)
		{
			return null;
		}

		const state = testRunStore.displayedNodeStates[props.block?.id] ?? null;

		return state !== null && testRunStore.canShowNodeStates ? state : null;
	});

	const testRunIntentDecision = computed((): TestRunNodeDecision | null => {
		if (runDiagnosticsStore.isActive)
		{
			return null;
		}

		const decision = testRunStore.decisionOfNode(props.block?.id);

		return Type.isPlainObject(decision?.intent) ? decision : null;
	});

	const testRunErrorMessage = computed((): string => testRunStore.nodeErrorMessages[props.block?.id] ?? '');

	const testRunStateMarker = computed((): TestRunStateMarker | null => {
		const nodeState = toValue(testRunNodeState);
		const marker = TEST_RUN_STATE_MARKERS[nodeState] ?? null;
		if (marker === null)
		{
			return null;
		}

		const label = Loc.getMessage(marker.phrase) ?? '';
		const intentLabel = intentLabelOf(nodeState, toValue(testRunIntentDecision), label);

		return {
			icon: marker.icon,
			label,
			modifier: marker.modifier,
			hint: intentLabel === null ? testRunErrorHintOf(nodeState, toValue(testRunErrorMessage)) : null,
			intentLabel,
		};
	});

	const hasTestDataBadge = computed((): boolean => {
		const nodeState = toValue(testRunNodeState);

		return toValue(testRunIntentDecision)?.decision === TEST_RUN_DECISIONS.SUBSTITUTED
			&& nodeState !== null
			&& nodeState !== TEST_RUN_NODE_STATES.ERROR
		;
	});

	const intentErrorMessage = computed((): string => {
		return toValue(testRunNodeState) === TEST_RUN_NODE_STATES.ERROR ? toValue(testRunErrorMessage) : '';
	});

	const intentPortTitle = computed((): string => {
		const port = toValue(testRunIntentDecision)?.port;

		return Number.isInteger(port) ? blockPortTitleOf(props.block, `${OUTPUT_PORT_ID_PREFIX}${port}`) : '';
	});

	return {
		testRunNodeState,
		testRunIntentDecision,
		testRunStateMarker,
		hasTestDataBadge,
		intentErrorMessage,
		intentPortTitle,
	};
}

function runDiagnosticsMarkerOf(marker: RunDiagnosticsStateMarker | null): RunDiagnosticsMarker | null
{
	if (marker === null)
	{
		return null;
	}

	return { icon: marker.icon, label: Loc.getMessage(marker.phrase) ?? '', modifier: marker.modifier };
}

// The state of a production run is read as it came: the display delays of the test run do not apply to it.
function useRunDiagnosticsMarker(props: { block: Object | null }): RunDiagnosticsMarkerState
{
	const runDiagnosticsStore = useRunDiagnosticsStore();

	const runDiagnosticsNodeState = computed((): RunNodeState | null => {
		return runDiagnosticsStore.nodeStateOf(props.block?.id);
	});

	const runDiagnosticsMarker = computed((): RunDiagnosticsMarker | null => {
		return runDiagnosticsMarkerOf(RUN_DIAGNOSTICS_STATE_MARKERS[toValue(runDiagnosticsNodeState)] ?? null);
	});

	const runDiagnosticsStopPoint = computed((): RunDiagnosticsMarker | null => {
		const isStopPoint = runDiagnosticsStore.nodeDiagnosticsOf(props.block?.id)?.stopPoint === true;

		return isStopPoint ? runDiagnosticsMarkerOf(RUN_DIAGNOSTICS_STOP_POINT_MARKER) : null;
	});

	return {
		runDiagnosticsNodeState,
		runDiagnosticsMarker,
		runDiagnosticsStopPoint,
		runDiagnosticsDetails: computed((): Object | null => runDiagnosticsStore.nodeDiagnosticsOf(props.block?.id)),
		runDiagnosticsWorkflowId: computed((): string => runDiagnosticsStore.selected?.run.workflowId ?? ''),
		runDiagnosticsOpenLabel: computed((): string => runDiagnosticsOpenLabelOf(props.block)),
	};
}

// The details are named after the node, so that the markers of the nodes differ for the screen reader.
function runDiagnosticsOpenLabelOf(block: Object | null): string
{
	const title = block?.activity?.Properties?.Title || block?.node?.title || '';
	if (Type.isStringFilled(title))
	{
		return Loc.getMessage('BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_DETAILS_ARIA', { '#NODE#': title }) ?? '';
	}

	return Loc.getMessage('BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_OPEN_ARIA') ?? '';
}

// The details of a node in a production run open from its marker the way the test run opens its block: by click
// or Enter, closed by Escape with the focus back on the marker. They go away with the marker itself.
function useRunDiagnosticsPopup(markerState: RunDiagnosticsMarkerState): RunDiagnosticsPopupState
{
	const { runDiagnosticsMarker: marker, runDiagnosticsOpenLabel: label } = markerState;
	const isRunDiagnosticsPopupShown = ref(false);
	const runDiagnosticsMarkerButton = ref(null);
	const runDiagnosticsPopup = ref(null);

	watch(marker, (value: RunDiagnosticsMarker | null): void => {
		if (value === null)
		{
			isRunDiagnosticsPopupShown.value = false;
		}
	});

	const runDiagnosticsPopupOptions = computed((): Object => ({
		bindElement: toValue(runDiagnosticsMarkerButton),
		closeByEsc: true,
		autoHide: true,
		focusTrap: true,
		ariaLabel: toValue(label),
		autoHideHandler: ({ target }): boolean => {
			return !toValue(runDiagnosticsMarkerButton)?.contains(target)
				&& !toValue(runDiagnosticsPopup)?.contains(target);
		},
	}));

	function onRunDiagnosticsPopupClose(): void
	{
		const isFocusInside = FocusNavigator.isFocusLost()
			|| toValue(runDiagnosticsPopup)?.contains(FocusNavigator.getActiveElement()) === true;
		isRunDiagnosticsPopupShown.value = false;
		if (isFocusInside)
		{
			toValue(runDiagnosticsMarkerButton)?.focus();
		}
	}

	return {
		isRunDiagnosticsPopupShown,
		runDiagnosticsMarkerButton,
		runDiagnosticsPopup,
		runDiagnosticsPopupOptions,
		toggleRunDiagnosticsPopup: (): void => {
			isRunDiagnosticsPopupShown.value = !toValue(isRunDiagnosticsPopupShown);
		},
		onRunDiagnosticsPopupClose,
	};
}

function intentTriggerHandlersOf(popup: IntentPopupControl): IntentTriggerHandlers
{
	function hoverIntent(trigger: IntentTrigger): void
	{
		if (!popup.isActivated())
		{
			popup.open(trigger, INTENT_OPEN_MODES.HOVER);
		}
	}

	function toggleIntent(trigger: IntentTrigger): void
	{
		const openTrigger = popup.openTrigger();
		if (openTrigger === null)
		{
			popup.open(trigger, INTENT_OPEN_MODES.ACTIVATE);

			return;
		}

		const isSameActivated = openTrigger === trigger && popup.isActivated();
		popup.close();
		if (!isSameActivated)
		{
			void nextTick(() => {
				if (!popup.isUnmounted())
				{
					popup.open(trigger, INTENT_OPEN_MODES.ACTIVATE);
				}
			});
		}
	}

	return { hoverIntent, toggleIntent };
}

function useIntentPopup(canOpen: (trigger: IntentTrigger) => boolean): IntentPopupState
{
	const intentTrigger = ref(null);
	const intentOpenMode: Ref<IntentOpenMode | null> = ref(null);
	const intentPopup = ref(null);
	const intentTriggerElements = { marker: ref(null), testData: ref(null) };
	let intentCloseTimer = null;
	let isUnmounted = false;

	const intentTriggerElement = (): HTMLElement | null => toValue(intentTriggerElements[toValue(intentTrigger)]);
	const isIntentActivated = (): boolean => toValue(intentOpenMode) === INTENT_OPEN_MODES.ACTIVATE;

	function cancelIntentClose(): void
	{
		clearTimeout(intentCloseTimer);
		intentCloseTimer = null;
	}

	function closeIntent(): void
	{
		cancelIntentClose();
		intentTrigger.value = null;
		intentOpenMode.value = null;
	}

	function isFocusOnIntentOrLost(): boolean
	{
		return FocusNavigator.isFocusLost()
			|| toValue(intentPopup)?.contains(FocusNavigator.getActiveElement()) === true
		;
	}

	function onIntentPopupClose(): void
	{
		const trigger = isIntentActivated() && isFocusOnIntentOrLost() ? intentTriggerElement() : null;
		closeIntent();
		trigger?.focus();
	}

	function openIntent(trigger: IntentTrigger, mode: IntentOpenMode): void
	{
		cancelIntentClose();
		intentTrigger.value = trigger;
		intentOpenMode.value = mode;
	}

	function scheduleIntentClose(): void
	{
		if (isIntentActivated())
		{
			return;
		}

		cancelIntentClose();
		intentCloseTimer = setTimeout(closeIntent, INTENT_HOVER_CLOSE_DELAY_MS);
	}

	const isIntentShown = computed((): boolean => {
		const trigger = toValue(intentTrigger);

		return trigger !== null && canOpen(trigger);
	});

	watch(isIntentShown, (isShown: boolean): void => {
		if (!isShown)
		{
			closeIntent();
		}
	});

	const intentPopupOptions = computed((): Object => ({
		bindElement: intentTriggerElement(),
		closeByEsc: true,
		ariaLabel: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_INTENT_REGION_ARIA') ?? '',
		focusTrap: isIntentActivated(),
		autoHideHandler: ({ target }): boolean => {
			return !intentTriggerElement()?.contains(target) && !toValue(intentPopup)?.contains(target);
		},
	}));

	onBeforeUnmount((): void => {
		isUnmounted = true;
		closeIntent();
	});

	return {
		intentTrigger,
		intentPopup,
		markerButton: intentTriggerElements.marker,
		testDataButton: intentTriggerElements.testData,
		isIntentShown,
		intentPopupOptions,
		...intentTriggerHandlersOf({
			open: openIntent,
			close: closeIntent,
			openTrigger: (): IntentTrigger | null => toValue(intentTrigger),
			isActivated: isIntentActivated,
			isUnmounted: (): boolean => isUnmounted,
		}),
		cancelIntentClose,
		scheduleIntentClose,
		onIntentPopupClose,
	};
}

// @vue/component
export const BlockContainer = {
	name: 'BlockContainer',
	components: {
		AgentGlow,
		BIcon,
		NodeDiagnosticsPopup,
		Popup,
		TestRunIntent,
		TestRunPinBadge,
	},
	directives: {
		hint,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			default: null,
		},
		/** @type Array<MenuItemOptions> */
		contextMenuItems: {
			type: Array,
			default: () => ([]),
		},
		width: {
			type: Number,
			default: null,
		},
		height: {
			type: Number,
			default: null,
		},
		highlighted: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		hoverable: {
			type: Boolean,
			default: true,
		},
		backgroundColor: {
			type: String,
			default: null,
		},
		borderColor: {
			type: String,
			default: null,
		},
	},
	setup(props): BlockContainerSetup
	{
		const {
			isOpen: isOpenContextMenu,
			showMenu,
			closeContextMenu,
		} = useContextMenu();
		const { inputState } = useBlockDiagram();

		const agentHighlightStore = useAgentHighlightStore();
		const testRunMarker = useTestRunMarker(props);
		const runDiagnosticsMarkerState = useRunDiagnosticsMarker(props);
		const { runDiagnosticsNodeState, runDiagnosticsStopPoint } = runDiagnosticsMarkerState;
		const { testRunNodeState, testRunIntentDecision, testRunStateMarker, hasTestDataBadge } = testRunMarker;
		const intentPopupState = useIntentPopup((trigger: IntentTrigger): boolean => {
			if (toValue(testRunIntentDecision) === null)
			{
				return false;
			}

			return trigger === 'marker' ? Boolean(toValue(testRunStateMarker)?.intentLabel) : toValue(hasTestDataBadge);
		});

		const isHighlighted = computed((): boolean => {
			return props.highlighted || toValue(testRunNodeState) === TEST_RUN_NODE_STATES.PASSED
				|| toValue(runDiagnosticsNodeState) === 'completed';
		});

		const isAgentHighlighted = computed((): boolean => {
			return agentHighlightStore.isBlockHighlighted(props.block?.id);
		});

		const isAgentHighlightAnimated = computed((): boolean => {
			return agentHighlightStore.isBlockHighlightAnimated(props.block?.id);
		});

		const isBlockActivated = computed((): boolean => {
			if (!props.block?.activity?.Activated)
			{
				return true;
			}

			return props.block.activity.Activated !== BX_FLAG_NO;
		});

		const blockContainerClassNames = computed((): { [string]: boolean } => ({
			[BLOCK_CONTAINER_CLASS_NAMES.base]: true,
			[BLOCK_CONTAINER_CLASS_NAMES.highlighted]: toValue(isHighlighted),
			[BLOCK_CONTAINER_CLASS_NAMES.testRunRunning]: toValue(testRunNodeState) === TEST_RUN_NODE_STATES.RUNNING,
			[BLOCK_CONTAINER_CLASS_NAMES.deactivated]: !toValue(isBlockActivated),
			[BLOCK_CONTAINER_CLASS_NAMES.stopPoint]: toValue(runDiagnosticsStopPoint) !== null,
			[BLOCK_CONTAINER_CLASS_NAMES.hoverable]: props.hoverable,
			[BLOCK_CONTAINER_CLASS_NAMES.aiHighlighted]: toValue(isAgentHighlighted),
			[BLOCK_CONTAINER_CLASS_NAMES.aiHighlightAnimated]: toValue(isAgentHighlightAnimated),
		}));

		const blockContainerStyle = computed((): { [string]: string } => {
			const style: { [string]: string } = {};

			if (props.width !== null)
			{
				style.width = `${props.width}px`;
			}

			if (props.height !== null)
			{
				style.height = `${props.height}px`;
			}

			if (props.backgroundColor !== null)
			{
				style.backgroundColor = props.backgroundColor;
			}

			const nodeState = toValue(testRunNodeState);
			if (nodeState === TEST_RUN_NODE_STATES.ERROR || toValue(runDiagnosticsNodeState) === 'error')
			{
				style.borderColor = TEST_RUN_ERROR_BORDER_COLOR;
			}
			else if (props.borderColor !== null && !toValue(isHighlighted) && nodeState !== TEST_RUN_NODE_STATES.RUNNING)
			{
				style.borderColor = props.borderColor;
			}

			return style;
		});

		function onShowContextMenu(event: MouseEvent): void
		{
			event.preventDefault();

			if (props.disabled)
			{
				return;
			}

			showMenu(
				{ clientX: event.clientX, clientY: event.clientY },
				{ items: props.contextMenuItems, ...getKeyboardMenuOptions(inputState, canvasFocusReturnForEvent(event)) },
			);
		}

		return {
			isOpenContextMenu,
			isBlockActivated,
			isAgentHighlighted,
			blockContainerClassNames,
			blockContainerStyle,
			...testRunMarker,
			...runDiagnosticsMarkerState,
			...useRunDiagnosticsPopup(runDiagnosticsMarkerState),
			...intentPopupState,
			testDataLabel: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATE_TEST_DATA_ARIA') ?? '',
			testDataIcon: Outline.DATABASE,
			onShowContextMenu,
			closeContextMenu,
		};
	},
	template: `
		<div
			:class="blockContainerClassNames"
			:data-testid="block ? 'bizprocdesigner-block-' + block.id : null"
			:style="blockContainerStyle"
			@mousedown="closeContextMenu"
			@contextmenu.stop="onShowContextMenu"
		>
			<slot
				:isOpenContextMenu="isOpenContextMenu"
				:isBlockActivated="isBlockActivated"
			/>
			<button
				v-if="testRunStateMarker?.intentLabel"
				ref="markerButton"
				type="button"
				class="editor-chart-block-container__test-run-state --opens-intent"
				:class="testRunStateMarker.modifier"
				:aria-label="testRunStateMarker.intentLabel"
				:aria-expanded="intentTrigger === 'marker' ? 'true' : 'false'"
				data-testid="bizprocdesigner-block-test-run-state"
				@mouseenter="hoverIntent('marker')"
				@mouseleave="scheduleIntentClose"
				@click="toggleIntent('marker')"
			>
				<BIcon :name="testRunStateMarker.icon" :size="16"/>
			</button>
			<span
				v-else-if="testRunStateMarker !== null"
				class="editor-chart-block-container__test-run-state"
				:class="testRunStateMarker.modifier"
				role="img"
				:aria-label="testRunStateMarker.label"
				:title="testRunStateMarker.hint === null ? testRunStateMarker.label : null"
				v-hint="testRunStateMarker.hint"
				data-testid="bizprocdesigner-block-test-run-state"
			>
				<BIcon :name="testRunStateMarker.icon" :size="16"/>
			</span>
			<button
				v-if="runDiagnosticsMarker !== null"
				ref="runDiagnosticsMarkerButton"
				type="button"
				class="editor-chart-block-container__test-run-state --opens-intent"
				:class="runDiagnosticsMarker.modifier"
				:aria-label="runDiagnosticsMarker.label"
				:aria-description="runDiagnosticsOpenLabel"
				aria-haspopup="dialog"
				:aria-expanded="isRunDiagnosticsPopupShown ? 'true' : 'false'"
				:title="runDiagnosticsMarker.label"
				data-testid="bizprocdesigner-block-run-diagnostics-state"
				@mousedown.stop
				@click.stop="toggleRunDiagnosticsPopup"
			>
				<BIcon :name="runDiagnosticsMarker.icon" :size="16"/>
			</button>
			<Popup
				v-if="isRunDiagnosticsPopupShown && runDiagnosticsDetails !== null"
				:options="runDiagnosticsPopupOptions"
				@close="onRunDiagnosticsPopupClose"
			>
				<div ref="runDiagnosticsPopup" tabindex="0" data-autofocus>
					<NodeDiagnosticsPopup :diagnostics="runDiagnosticsDetails" :workflowId="runDiagnosticsWorkflowId"/>
				</div>
			</Popup>
			<span
				v-if="runDiagnosticsStopPoint !== null"
				class="editor-chart-block-container__run-diagnostics-stop-point"
				role="img"
				:aria-label="runDiagnosticsStopPoint.label"
				:title="runDiagnosticsStopPoint.label"
				data-testid="bizprocdesigner-block-run-diagnostics-stop-point"
			>
				<BIcon :name="runDiagnosticsStopPoint.icon" :size="16"/>
			</span>
			<button
				v-if="hasTestDataBadge"
				ref="testDataButton"
				type="button"
				class="editor-chart-block-container__test-run-test-data"
				:aria-label="testDataLabel"
				:aria-expanded="intentTrigger === 'testData' ? 'true' : 'false'"
				data-testid="bizprocdesigner-block-test-run-test-data"
				@mouseenter="hoverIntent('testData')"
				@mouseleave="scheduleIntentClose"
				@click="toggleIntent('testData')"
			>
				<BIcon :name="testDataIcon" :size="16"/>
			</button>
			<Popup
				v-if="isIntentShown"
				ref="intentPopup"
				:options="intentPopupOptions"
				@close="onIntentPopupClose"
			>
				<div
					class="editor-chart-block-container__test-run-intent"
					tabindex="0"
					data-autofocus
					data-testid="bizprocdesigner-block-test-run-intent-popup"
					@mouseenter="cancelIntentClose"
					@mouseleave="scheduleIntentClose"
				>
					<div
						v-if="intentErrorMessage"
						class="editor-chart-block-container__test-run-intent-error"
						data-testid="bizprocdesigner-block-test-run-intent-error"
					>{{ intentErrorMessage }}</div>
					<TestRunIntent :decision="testRunIntentDecision" :portTitle="intentPortTitle" isRegion/>
				</div>
			</Popup>
			<TestRunPinBadge :blockId="block?.id ?? null"/>
			<AgentGlow v-if="isAgentHighlighted"/>
		</div>
	`,
};
