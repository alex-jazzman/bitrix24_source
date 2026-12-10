import 'ui.design-tokens';
import 'ui.design-tokens.air';
import { defineComponent, type PropType } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { CallOutcome, type CallListRow, type CallOutcomeType } from '../../types/call-list-row';
import { type CallTimeFormat, CallTimeFormatKey } from '../../types/call-time-format';
import { type CopilotName, CopilotNameKey } from '../../types/copilot-name';
import { CallRowAvatar } from '../call-row-avatar/call-row-avatar';

import '../../css/call-row.css';

const SECONDS_IN_HOUR = 3600;
const SECONDS_IN_MINUTE = 60;

// The name the server itself falls back to: a label with an empty name would read as broken.
const FALLBACK_COPILOT_NAME = 'CoPilot';

// Closed by the type: a new outcome does not compile until a phrase of its own is written here.
const OUTCOME_PHRASES: Record<CallOutcomeType, string> = {
	[CallOutcome.Answered]: 'CALL_SYNC_CALLS_ROW_OUTCOME_ANSWERED',
	[CallOutcome.Missed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_MISSED',
	[CallOutcome.Declined]: 'CALL_SYNC_CALLS_ROW_OUTCOME_DECLINED',
	[CallOutcome.Completed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_COMPLETED',
	[CallOutcome.NoAnswer]: 'CALL_SYNC_CALLS_ROW_OUTCOME_NO_ANSWER',
};

export const CallRow = defineComponent({
	name: 'CallSyncCallsRow',
	components: { CallRowAvatar },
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
	},
	computed: {
		testId(): string
		{
			return `call-sync-calls-row-${this.row.id}`;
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
		timeTestId(): string
		{
			return `call-sync-calls-row-time-${this.row.id}`;
		},
		isMissed(): boolean
		{
			return this.row.outcome === CallOutcome.Missed;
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
	methods: {
		getMessage(messageId: string, replacements?: Record<string, string>): string
		{
			return (this.loc as LocFunction)(messageId, replacements);
		},
	},
	// The row is not interactive until the choice of a row arrives. The mark of the follow-up is drawn
	// inside the avatar, which is hidden from the screen reader, so the fact reaches the reader as a
	// visually hidden phrase of the row.
	template: /* HTML */ `
		<li class="call-sync-calls-row" :class="{ '--missed': isMissed }" :data-testid="testId">
			<CallRowAvatar
				:test-id="avatarTestId"
				:title="row.title"
				:avatar="row.avatar"
				:color="row.color"
				:has-follow-up="row.hasFollowUp"
			/>
			<div class="call-sync-calls-row__text">
				<span class="call-sync-calls-row__title" :data-testid="titleTestId">{{ row.title }}</span>
				<span v-if="row.hasFollowUp" class="call-sync-calls-row__follow-up" :data-testid="followUpTestId">
					{{ followUpLabel }}
				</span>
				<span class="call-sync-calls-row__caption" :data-testid="captionTestId">
					<span>{{ outcomeLabel }}</span>
					<template v-if="durationLabel">
						<span class="call-sync-calls-row__separator" aria-hidden="true"/>
						<span>{{ durationLabel }}</span>
					</template>
				</span>
			</div>
			<span v-if="timeLabel" class="call-sync-calls-row__time" :data-testid="timeTestId">{{ timeLabel }}</span>
		</li>
	`,
});
