import { Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';

import { formatTranscriptTime, prepareTranscriptSegments } from '../../lib/transcript-segments';
import { type TranscriptionBlockData, type TranscriptTurn } from '../../types';

export const TranscriptContent = defineComponent({
	name: 'TranscriptContent',

	props: {
		blockData: {
			type: Object as PropType<TranscriptionBlockData>,
			required: true,
		},
		testIdPrefix: {
			type: String,
			required: true,
		},
		canPlayRecord: {
			type: Boolean,
			default: false,
		},
	},

	emits: ['turnSelected'],

	computed: {
		turns(): TranscriptTurn[] | null
		{
			return prepareTranscriptSegments(this.blockData.segments);
		},
		showHint(): boolean
		{
			return this.blockData.canSeparateSpeakers === true && this.turns === null;
		},
	},

	methods: {
		getTurnHeader(turn: TranscriptTurn): string
		{
			return `${formatTranscriptTime(turn.startSeconds)}—${formatTranscriptTime(turn.endSeconds)}`;
		},
		getPlayLabel(turn: TranscriptTurn): string
		{
			return Loc.getMessage('CRM_AI_REPORT_DRAWER_TRANSCRIPT_TIMECODE_ARIA_PLAY', {
				'#RANGE#': this.getTurnHeader(turn),
			}) ?? '';
		},
		getCopyText(): string
		{
			return this.turns?.map((turn) => `${this.getTurnHeader(turn)}\n${turn.text}`).join('\n\n')
				?? this.blockData.text
			;
		},
		getSearchArea(): HTMLElement
		{
			return this.$refs.textContainer as HTMLElement;
		},
		openHelp(): void
		{
			const helpdeskCode = 23_240_682;
			const helper = (window.top as Window & {
				BX?: { Helper?: { show: (query: string) => void } },
			}).BX?.Helper;
			helper?.show(`redirect=detail&code=${helpdeskCode}`);
		},
	},

	template: `
		<div>
			<div v-if="turns" :data-testid="testIdPrefix + '-body'" ref="textContainer">
				<div
					v-for="(turn, index) in turns"
					:key="index"
					class="crm-ai-report-drawer__transcript-turn"
					:data-testid="testIdPrefix + '-turn'"
				>
					<div class="crm-ai-report-drawer__transcript-turn-header">
						<button
							v-if="canPlayRecord"
							type="button"
							class="crm-ai-report-drawer__transcript-time --action"
							:data-testid="testIdPrefix + '-turn-header'"
							:aria-label="getPlayLabel(turn)"
							@click="$emit('turnSelected', turn.startSeconds)"
						>{{ getTurnHeader(turn) }}</button>
						<span
							v-else
							class="crm-ai-report-drawer__transcript-time"
							:data-testid="testIdPrefix + '-turn-header'"
						>{{ getTurnHeader(turn) }}</span>
					</div>
					<p class="crm-ai-report-drawer__text-transcription">{{ turn.text }}</p>
				</div>
			</div>
			<p
				v-else
				class="crm-ai-report-drawer__text-transcription"
				:data-testid="testIdPrefix + '-body'"
				ref="textContainer"
			>{{ blockData.text }}</p>
			<div
				v-if="showHint"
				class="crm-ai-report-drawer__transcript-hint ui-typography-text-sm"
				:data-testid="testIdPrefix + '-hint'"
			>
				{{ loc('CRM_AI_REPORT_DRAWER_TRANSCRIPT_HINT') }}
				<button
					type="button"
					class="crm-ai-report-drawer__transcript-help"
					:data-testid="testIdPrefix + '-help'"
					@click="openHelp"
				>{{ loc('CRM_AI_REPORT_DRAWER_TRANSCRIPT_HELP') }}</button>
			</div>
		</div>
	`,
});
