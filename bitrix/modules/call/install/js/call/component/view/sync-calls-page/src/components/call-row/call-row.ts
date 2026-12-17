import 'ui.design-tokens';
import 'ui.design-tokens.air';
import { type ComponentPublicInstance, defineComponent, type PropType, useId } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { rowTestId } from '../../lib/row-node/row-node';
import {
	CallKind,
	type CallKindType,
	CallOutcome,
	type CallListRow,
	type CallOutcomeType,
} from '../../types/call-list-row';
import { type CallTimeFormat, CallTimeFormatKey } from '../../types/call-time-format';
import { type CopilotName, CopilotNameKey } from '../../types/copilot-name';
import { CallRowAvatar } from '../call-row-avatar/call-row-avatar';
import { ParticipantsPopup } from '../participants-popup/participants-popup';
import { ParticipantsStack } from '../participants-stack/participants-stack';

import '../../css/call-row.css';

const SECONDS_IN_HOUR = 3600;
const SECONDS_IN_MINUTE = 60;

// The name the server itself falls back to: a label with an empty name would read as broken.
const FALLBACK_COPILOT_NAME = 'CoPilot';

// A scroll of the list under a still cursor brings row after row under it: the delay lets them pass without a layer.
const OPEN_DELAY_MS = 400;

// The shorter of the two: the cursor has to reach the layer before it goes.
const CLOSE_DELAY_MS = 200;

// No timer running; the browser counts its timers from one.
const NO_TIMER = 0;

// The trap of a pinned layer: a press of the stack -- by the mouse, a key or the virtual cursor of a reader alike --
// is a wish to go in. A hover gets an explicit false instead: with nothing said, main.popup asks the accessibility
// settings of the portal, and a layer opened by a hover would take the focus away from the reader.
const PRESS_FOCUS_TRAP = Object.freeze({ initialFocus: 'container' });

// Closed by the type: a new outcome does not compile until a phrase of its own is written here.
const OUTCOME_PHRASES: Record<CallOutcomeType, string> = {
	[CallOutcome.Answered]: 'CALL_SYNC_CALLS_ROW_OUTCOME_ANSWERED',
	[CallOutcome.Missed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_MISSED',
	[CallOutcome.Declined]: 'CALL_SYNC_CALLS_ROW_OUTCOME_DECLINED',
	[CallOutcome.Completed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_COMPLETED',
	[CallOutcome.NoAnswer]: 'CALL_SYNC_CALLS_ROW_OUTCOME_NO_ANSWER',
};

// What the press of the row leads to, told by the kind of the row alone -- the very predicate the list
// branches on. Closed by the type, like the outcomes: a new kind does not compile without a phrase.
const ACTION_PHRASES: Record<CallKindType, string> = {
	[CallKind.Chat]: 'CALL_SYNC_CALLS_ROW_ACTION_OPEN_CHAT_ARIA',
	[CallKind.Conference]: 'CALL_SYNC_CALLS_ROW_ACTION_OPEN_CHAT_ARIA',
	[CallKind.Telephony]: 'CALL_SYNC_CALLS_ROW_ACTION_CALL_ARIA',
};

// A private call, a record of telephony and a call nobody joined draw no stack and open no layer. The stack is a
// third line of the text, so the list counts the height of the row by this very predicate (rowHeightOf() of
// call-list.ts): the class of the tall row and the count of the window cannot part.
export function hasParticipantsStack(row: CallListRow): boolean
{
	return row.participants.length > 0;
}

// The ids of the nodes the name of the button is spelled out of. They come from useId() and never from
// the id of the record: two columns on one document draw the same records.
type CallRowNameIds = {
	actionId: string;
	participantsLabelId: string;
	captionId: string;
	timeId: string;
	followUpId: string;
	unseenId: string;
};

// The layer of participants is drawn by a condition and never kept standing: a popup per row would build one for
// every row of the window.
type CallRowLayerState = {
	isLayerOpen: boolean;
	// opened or pinned by a press: the layer holds the focus, speaks and stays when the cursor leaves
	isLayerPinned: boolean;
	// the node of the stack, taken at the moment of the opening
	layerBindElement: HTMLElement | null;
	layerFocusTrap: false | typeof PRESS_FOCUS_TRAP;
	openTimer: number;
	closeTimer: number;
};

type CallRowLayer = {
	contains: (node: Node) => boolean;
};

export const CallRow = defineComponent({
	name: 'CallSyncCallsRow',
	components: { CallRowAvatar, ParticipantsPopup, ParticipantsStack },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
		// The view layer is built with skip_core and has no date library: a page assembled without
		// the formatting does not fall, it draws no time.
		timeFormat: {
			from: CallTimeFormatKey,
			default:
				(): CallTimeFormat => (): string => '',
		},
		copilotName: {
			from: CopilotNameKey,
			default: '',
		},
	},
	props: {
		row: {
			type: Object as PropType<CallListRow>,
			required: true,
		},
		selected: {
			type: Boolean,
			default: false,
		},
		// The list keeps one stop of the Tab walk and gives it to one row at most.
		tabStop: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['select', 'activate'],
	setup(): CallRowNameIds
	{
		return {
			actionId: useId(),
			participantsLabelId: useId(),
			captionId: useId(),
			timeId: useId(),
			followUpId: useId(),
			unseenId: useId(),
		};
	},
	data(): CallRowLayerState
	{
		return {
			isLayerOpen: false,
			isLayerPinned: false,
			layerBindElement: null,
			layerFocusTrap: false,
			openTimer: NO_TIMER,
			closeTimer: NO_TIMER,
		};
	},
	computed: {
		testId(): string
		{
			return rowTestId(this.row.id);
		},
		avatarTestId(): string
		{
			return `call-sync-calls-row-avatar-${this.row.id}`;
		},
		titleTestId(): string
		{
			return `call-sync-calls-row-title-${this.row.id}`;
		},
		followUpTestId(): string
		{
			return `call-sync-calls-row-follow-up-${this.row.id}`;
		},
		captionTestId(): string
		{
			return `call-sync-calls-row-caption-${this.row.id}`;
		},
		participantsTestId(): string
		{
			return `call-sync-calls-row-participants-${this.row.id}`;
		},
		hasParticipants(): boolean
		{
			return hasParticipantsStack(this.row);
		},
		timeTestId(): string
		{
			return `call-sync-calls-row-time-${this.row.id}`;
		},
		asideTestId(): string
		{
			return `call-sync-calls-row-aside-${this.row.id}`;
		},
		unseenTestId(): string
		{
			return `call-sync-calls-row-unseen-${this.row.id}`;
		},
		// The column of the right edge is the union of its two nodes and never a condition of its own.
		hasAside(): boolean
		{
			return this.timeLabel !== '' || this.row.isUnseen;
		},
		rowModifiers(): Record<string, boolean>
		{
			return {
				'--missed': this.row.outcome === CallOutcome.Missed,
				'--selected': this.selected,
				'--with-participants': this.hasParticipants,
			};
		},
		// The parts that are not drawn fall out of the name together with their nodes.
		labelledBy(): string
		{
			const ids: string[] = [this.actionId];

			if (this.hasParticipants)
			{
				ids.push(this.participantsLabelId);
			}

			ids.push(this.captionId);

			if (this.timeLabel !== '')
			{
				ids.push(this.timeId);
			}

			if (this.row.hasFollowUp)
			{
				ids.push(this.followUpId);
			}

			// the circle closes the row on the screen, and its phrase closes the name
			if (this.row.isUnseen)
			{
				ids.push(this.unseenId);
			}

			return ids.join(' ');
		},
		// The order of the action and the title belongs to the language, so both are one phrase.
		actionLabel(): string
		{
			return this.getMessage(ACTION_PHRASES[this.row.kind], { '#VALUE#': this.row.title });
		},
		outcomeLabel(): string
		{
			return this.getMessage(OUTCOME_PHRASES[this.row.outcome]);
		},
		// No positive duration means no duration and no separator, whatever the outcome.
		durationLabel(): string
		{
			const duration = this.row.duration;

			if (duration === null || duration <= 0)
			{
				return '';
			}

			const hours = Math.floor(duration / SECONDS_IN_HOUR);
			const minutes = Math.floor((duration % SECONDS_IN_HOUR) / SECONDS_IN_MINUTE);
			const seconds = duration % SECONDS_IN_MINUTE;
			const parts: string[] = [];

			if (hours > 0)
			{
				parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_HOURS', { '#VALUE#': String(hours) }));
			}

			if (minutes > 0)
			{
				parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_MINUTES', { '#VALUE#': String(minutes) }));
			}

			if (seconds > 0)
			{
				parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_SECONDS', { '#VALUE#': String(seconds) }));
			}

			return parts.join(' ');
		},
		followUpLabel(): string
		{
			const copilotName = (this.copilotName as CopilotName) || FALLBACK_COPILOT_NAME;

			return this.getMessage('CALL_SYNC_CALLS_ROW_FOLLOW_UP', { '#COPILOT_NAME#': copilotName });
		},
		timeLabel(): string
		{
			if (this.row.statusTime === null)
			{
				return '';
			}

			return (this.timeFormat as CallTimeFormat)(this.row.statusTime);
		},
	},
	// A row leaves the window by a scroll as well, and a timer left behind would open a layer over a row that is gone.
	beforeUnmount(): void
	{
		this.cancelTimers();
		this.stopListeningToEscape();
		this.stopListeningToEscapeKeyUp();
	},
	methods: {
		getMessage(messageId: string, replacements?: Record<string, string>): string
		{
			return (this.loc as LocFunction)(messageId, replacements);
		},
		// The layer is drawn into a frame of the portal, away from the item, and is a part of the row all the same:
		// the list asks the row, and not its item, whether the focus stands in it.
		contains(node: Node): boolean
		{
			const layer = this.$refs.layer as CallRowLayer | undefined;

			return (this.$el as HTMLElement).contains(node) || (layer?.contains(node) ?? false);
		},
		handleClick(): void
		{
			this.$emit('select', this.row.id);
		},
		// Whichever of its two nodes the focus entered, the row is the one the Tab walk comes back to.
		handleFocusIn(): void
		{
			this.$emit('activate', this.row.id);
		},
		// A row with no stack leaves the key to the browser.
		handleButtonArrowRight(event: KeyboardEvent): void
		{
			const stack = this.stackNode();

			if (stack === null)
			{
				return;
			}

			event.preventDefault();
			stack.focus();
		},
		handleStackArrowLeft(event: KeyboardEvent): void
		{
			event.preventDefault();
			(this.$refs.button as HTMLButtonElement | undefined)?.focus();
		},
		// A press opens the layer pinned, pins the one a hover opened and closes a pinned one, as the expanded state
		// of the stack tells. Pinning a layer gives it the trap, and the popup builds its frame anew for it.
		handleParticipantsPress(): void
		{
			this.cancelTimers();

			if (!this.isLayerOpen)
			{
				this.openLayer(true);

				return;
			}

			if (this.isLayerPinned)
			{
				this.closeLayer();

				return;
			}

			this.pinLayer();
		},
		stackNode(): HTMLElement | null
		{
			const stack = this.$refs.stack as ComponentPublicInstance | undefined;

			return stack?.$el instanceof HTMLElement ? stack.$el : null;
		},
		openLayer(isPinned: boolean): void
		{
			const stack = this.stackNode();

			if (stack === null)
			{
				return;
			}

			this.layerBindElement = stack;
			this.layerFocusTrap = isPinned ? PRESS_FOCUS_TRAP : false;
			this.isLayerPinned = isPinned;
			this.isLayerOpen = true;
			this.listenToEscape();
		},
		pinLayer(): void
		{
			this.layerFocusTrap = PRESS_FOCUS_TRAP;
			this.isLayerPinned = true;
		},
		closeLayer(): void
		{
			this.cancelTimers();
			this.stopListeningToEscape();
			this.isLayerOpen = false;
			this.isLayerPinned = false;
			this.layerBindElement = null;
		},
		// The layer takes its nodes away: a focus inside it goes back to the stack, a focus anywhere else stays where
		// it is.
		closeLayerReturningFocus(focused: EventTarget | null): void
		{
			const layer = this.$refs.layer as CallRowLayer | undefined;
			const isFocusInLayer = focused instanceof Node && (layer?.contains(focused) ?? false);

			this.closeLayer();

			if (isFocusInLayer)
			{
				this.stackNode()?.focus();
			}
		},
		// A name leads to the card of a person, which comes over the page. The layer goes before the card comes: left
		// under it, the layer would take the first Escape, and the card would start from a node about to go.
		handleProfileOpening(): void
		{
			this.closeLayerReturningFocus(document.activeElement);
		},
		// The stack alone opens the layer by a hover: the rest of the row is the target of the press that chooses it.
		handleStackEnter(): void
		{
			this.cancelCloseTimer();

			const isOpenOrOpening = this.isLayerOpen || this.openTimer !== NO_TIMER;

			if (isOpenOrOpening)
			{
				return;
			}

			this.openTimer = window.setTimeout((): void => {
				this.openTimer = NO_TIMER;
				this.openLayer(false);
			}, OPEN_DELAY_MS);
		},
		handleStackLeave(): void
		{
			this.cancelOpenTimer();
			this.scheduleClose();
		},
		handleLayerEnter(): void
		{
			this.cancelCloseTimer();
		},
		handleLayerLeave(): void
		{
			this.scheduleClose();
		},
		// A pinned layer is closed by a press, by Escape, by a press outside or by a name opening a card, and never by
		// the cursor leaving.
		scheduleClose(): void
		{
			const isClosingOrClosed = !this.isLayerOpen || this.closeTimer !== NO_TIMER;

			if (isClosingOrClosed || this.isLayerPinned)
			{
				return;
			}

			this.closeTimer = window.setTimeout((): void => {
				this.closeTimer = NO_TIMER;
				this.closeLayer();
			}, CLOSE_DELAY_MS);
		},
		cancelOpenTimer(): void
		{
			clearTimeout(this.openTimer);
			this.openTimer = NO_TIMER;
		},
		cancelCloseTimer(): void
		{
			clearTimeout(this.closeTimer);
			this.closeTimer = NO_TIMER;
		},
		cancelTimers(): void
		{
			this.cancelOpenTimer();
			this.cancelCloseTimer();
		},
		// While the layer is open, the first Escape anywhere on the page is the layer's. The window hears it first, on
		// the way down, and the key goes no further: the search would empty its field by it, the root of the page
		// would clear the choice, and the slider would close the page. The binding is native since main.core is kept
		// out of the dependencies of this view.
		listenToEscape(): void
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			window.addEventListener('keydown', this.handleDocumentEscape, true);
		},
		stopListeningToEscape(): void
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			window.removeEventListener('keydown', this.handleDocumentEscape, true);
		},
		// The key is cancelled as well as stopped: the browser empties a search field by Escape itself, as the default
		// action, and a stopped event still takes it.
		handleDocumentEscape(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || !this.isLayerOpen)
			{
				return;
			}

			event.stopPropagation();
			event.preventDefault();
			this.listenToEscapeKeyUp();
			this.closeLayerReturningFocus(event.target);
		},
		// main.popup closes by the keyup of Escape, so the keydown taken alone would leave its pair to close an open
		// menu of the page together with the layer. The pair is taken on the way down as well, once: the layer is
		// closed by then, and the listener outlives it until the key is let go of. A keyup has no default action, so
		// nothing is cancelled.
		listenToEscapeKeyUp(): void
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			window.addEventListener('keyup', this.handleEscapeKeyUp, true);
		},
		stopListeningToEscapeKeyUp(): void
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			window.removeEventListener('keyup', this.handleEscapeKeyUp, true);
		},
		handleEscapeKeyUp(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape')
			{
				return;
			}

			event.stopPropagation();
			this.stopListeningToEscapeKeyUp();
		},
	},
	// The item holds an empty button stretched over the whole row and the layer of the content above it.
	// The button is the first child of the item, and the mark and the place of the row stay on the item:
	// the list walks the rows by the first button of an item, and the specs of the page read the item.
	//
	// The name of the button is spelled out of the nodes of the content, opened by the phrase of the
	// action: told by its data alone, a row leading to a chat and one leading to a call sound the same.
	// The phrase carries the title, so the drawn title stays out of the name. Every node of the name is
	// hidden from the reading order -- it stands outside the button and would be met a second time -- and
	// is read into the name all the same. The mark of the follow-up is drawn inside the avatar, which is
	// hidden too, so the fact reaches the name as a visually hidden phrase.
	//
	// The circle of an unseen record is an indicator and never a control. It stands in the column of the right edge
	// under the cell of the time and never inside it: that cell is drawn only with a label of the time. Its digit
	// always says the same, so the name takes the hidden phrase beside it, last of all.
	//
	// The selected row is marked by aria-current: aria-selected belongs to the pattern of a listbox.
	//
	// The stack of participants is the one node of the content that takes a press. It stands in the text between the
	// title and the caption and never inside the button, which takes no interactive content. Its count is its own
	// name and a part of the name of the row.
	//
	// The list is one stop of the Tab walk: the button of the row given the stop holds it, every other button of a
	// row and every stack stay out of the walk. The arrow right leads from the button to the stack of its row and
	// the arrow left back; the arrows up and down are the list's. An arrow held with a modifier stays the browser's:
	// Alt with it goes through the history, Shift with it selects.
	//
	// The layer the stack opens is content on a hover and on a press, not a menu. A hover over the stack opens it
	// to be looked at: it stays while the cursor is inside it, takes no focus and says nothing. A press pins it: it
	// takes the focus, speaks and stays until a second press, Escape or a press outside. A name opening a card closes
	// either of the two. The popup draws itself into a container of the portal, so nothing of it lands among the
	// children of the item.
	template: /* HTML */ `
		<li
			class="call-sync-calls-row"
			:class="rowModifiers"
			:data-testid="testId"
			@focusin="handleFocusIn"
		>
			<button
				ref="button"
				type="button"
				class="call-sync-calls-row__button"
				:tabindex="tabStop ? 0 : -1"
				:aria-current="selected ? 'true' : null"
				:aria-labelledby="labelledBy"
				@click="handleClick"
				@keydown.right.exact="handleButtonArrowRight"
			/>
			<span class="call-sync-calls-row__content">
				<CallRowAvatar
					:test-id="avatarTestId"
					:title="row.title"
					:avatar="row.avatar"
					:color="row.color"
					:has-follow-up="row.hasFollowUp"
				/>
				<span class="call-sync-calls-row__text">
					<span
						:id="actionId"
						class="call-sync-calls-visually-hidden"
						aria-hidden="true"
					>{{ actionLabel }}</span>
					<span
						class="call-sync-calls-row__title"
						:data-testid="titleTestId"
						aria-hidden="true"
					>{{ row.title }}</span>
					<ParticipantsStack
						v-if="hasParticipants"
						ref="stack"
						:test-id="participantsTestId"
						:label-id="participantsLabelId"
						:participants="row.participants"
						:total="row.participantsTotal"
						:expanded="isLayerOpen"
						@press="handleParticipantsPress"
						@keydown.left.exact="handleStackArrowLeft"
						@mouseenter="handleStackEnter"
						@mouseleave="handleStackLeave"
					/>
					<span
						v-if="row.hasFollowUp"
						:id="followUpId"
						class="call-sync-calls-visually-hidden"
						:data-testid="followUpTestId"
						aria-hidden="true"
					>{{ followUpLabel }}</span>
					<span
						:id="captionId"
						class="call-sync-calls-row__caption"
						:data-testid="captionTestId"
						aria-hidden="true"
					>
						<span>{{ outcomeLabel }}</span>
						<template v-if="durationLabel">
							<span class="call-sync-calls-row__separator" aria-hidden="true"/>
							<span>{{ durationLabel }}</span>
						</template>
					</span>
				</span>
				<span v-if="hasAside" class="call-sync-calls-row__aside" :data-testid="asideTestId">
					<span
						v-if="timeLabel"
						:id="timeId"
						class="call-sync-calls-row__time"
						:data-testid="timeTestId"
						aria-hidden="true"
					>{{ timeLabel }}</span>
					<span v-if="row.isUnseen" class="call-sync-calls-row__unseen" :data-testid="unseenTestId">
						<span aria-hidden="true">1</span>
						<span
							:id="unseenId"
							class="call-sync-calls-visually-hidden"
							aria-hidden="true"
						>{{ getMessage('CALL_SYNC_CALLS_ROW_UNSEEN_ARIA') }}</span>
					</span>
				</span>
			</span>
			<ParticipantsPopup
				v-if="isLayerOpen"
				ref="layer"
				:source-call-id="row.sourceCallId"
				:participants="row.participants"
				:total="row.participantsTotal"
				:bind-element="layerBindElement"
				:focus-trap="layerFocusTrap"
				:quiet="!isLayerPinned"
				@close="closeLayer"
				@profile-opening="handleProfileOpening"
				@pointer-enter="handleLayerEnter"
				@pointer-leave="handleLayerLeave"
			/>
		</li>
	`,
});
