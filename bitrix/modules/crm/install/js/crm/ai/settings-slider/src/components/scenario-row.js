import { NoticePopup } from 'crm.notice-popup';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { HeadlineSm, TextSm } from 'ui.system.typography.vue';

import { getTopBX } from '../services/top-window';
import { getAvailabilityReasonText, ROW_FIELDS, SUBSCRIPTION_REQUIRED_REASON_CODE } from '../store/helpers';
import { ChannelModeSelect } from './channel-mode-select';
import { ScenarioStatus } from './scenario-status';
import { WarningBanner } from './warning-banner';

export const SCENARIO_ICONS = Object.freeze({
	transcription: Outline.VOICE_TO_MESSAGE,
	summarize: Outline.LIST_AI_2,
	fillFields: Outline.FORM,
	analyzeCommunication: Outline.LIST_TASKS_ADD,
	callAssessment: Outline.SPEED_METER,
});

// The text of the subscription banner above the rows: the locked fields of a row that waits for it refer to it.
export const SUBSCRIPTION_REASON_TEXT_ID = 'crm-ai-settings-slider-subscription-reason';

// @vue/component
export const ScenarioRow = {
	name: 'ScenarioRow',
	components: {
		BIcon,
		ChannelModeSelect,
		HeadlineSm,
		ScenarioStatus,
		TextSm,
		WarningBanner,
	},
	emits: ['select-channel-mode'],
	props: {
		scenario: {
			type: Object,
			required: true,
		},
		status: {
			type: Object,
			required: true,
		},
		subscriptionBannerShown: {
			type: Boolean,
			default: true,
		},
		rowState: {
			type: Object,
			required: true,
		},
	},
	computed: {
		iconName(): string
		{
			// Own keys only: a code like "constructor" must not pick up a member of Object.prototype.
			return Object.prototype.hasOwnProperty.call(SCENARIO_ICONS, this.scenario.code)
				? SCENARIO_ICONS[this.scenario.code]
				: Outline.BITRIX_GPT
			;
		},

		statusText(): string
		{
			return this.getMessage(this.status.messageId);
		},

		notice(): ?Object
		{
			return this.rowState.notice;
		},

		noticeText(): string
		{
			return this.notice ? getAvailabilityReasonText(this.notice.reasonCode, this.getMessage.bind(this)) : '';
		},

		// A reason without a phrase gets no block: an empty one would tell nothing.
		hasWarning(): boolean
		{
			return this.noticeText !== '';
		},

		// By the scenario code: rows with the same reason are on the screen together.
		noticeTextId(): string
		{
			return `crm-ai-settings-slider-reason-${this.scenario.code}`;
		},

		noticeActionText(): string
		{
			const actionType = this.notice?.action?.type;
			if (actionType !== 'sidePanel' && actionType !== 'accessDenied')
			{
				return '';
			}

			return this.getMessage(
				this.notice.reasonCode === 'global_disabled'
					? 'CRM_AI_AUTOMATION_SLIDER_ENABLE_BUTTON'
					: 'CRM_AI_AUTOMATION_SLIDER_CONFIGURE_BUTTON',
			);
		},

		hasFields(): boolean
		{
			return this.rowState.fields !== ROW_FIELDS.HIDDEN;
		},

		isLocked(): boolean
		{
			return this.rowState.fields === ROW_FIELDS.LOCKED;
		},

		// The text that tells why the fields are locked: the block of the row or the subscription banner.
		lockReasonId(): string
		{
			if (!this.isLocked)
			{
				return '';
			}

			if (this.hasWarning)
			{
				return this.noticeTextId;
			}

			return this.subscriptionBannerShown
				&& this.scenario.availability?.reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE
				? SUBSCRIPTION_REASON_TEXT_ID
				: ''
			;
		},
	},
	methods: {
		getMessage(messageKey, replacements = {}): string
		{
			return this.$Bitrix.Loc.getMessage(messageKey, replacements);
		},

		selectChannelMode(payload): void
		{
			this.$emit('select-channel-mode', {
				scenarioCode: this.scenario.code,
				channelCode: payload.channelCode,
				option: payload.option,
			});
		},

		handleNoticeAction(event): void
		{
			const action = this.notice.action;
			if (action.type === 'sidePanel')
			{
				getTopBX()?.SidePanel?.Instance?.open(action.url);
			}
			else if (action.type === 'accessDenied')
			{
				// currentTarget is the button only while the click is handled.
				NoticePopup.showAccessDenied(event.currentTarget);
			}
		},
	},
	// language=Vue
	template: `
		<div class="crm-ai-settings-slider__row">
			<BIcon :name="iconName" class="crm-ai-settings-slider__row-icon" aria-hidden="true"/>
			<HeadlineSm accent tag="h4" class="crm-ai-settings-slider__row-title">{{ scenario.title }}</HeadlineSm>
			<div class="crm-ai-settings-slider__row-status">
				<ScenarioStatus :is-working="status.isWorking" :text="statusText"/>
			</div>
			<TextSm
				v-if="scenario.description"
				tag="div"
				class="crm-ai-settings-slider__row-description"
			>{{ scenario.description }}</TextSm>
			<WarningBanner
				v-if="hasWarning"
				:text="noticeText"
				:text-id="noticeTextId"
				:action-text="noticeActionText"
				class="crm-ai-settings-slider__row-warning"
				@action="handleNoticeAction"
			/>
			<div
				v-if="hasFields"
				class="crm-ai-settings-slider__row-fields"
			>
				<ChannelModeSelect
					v-for="channel in scenario.channels"
					:key="scenario.code + ':' + channel.code"
					:channel="channel"
					:scenario-code="scenario.code"
					:locked="isLocked"
					:described-by="lockReasonId"
					@change="selectChannelMode"
				/>
			</div>
		</div>
	`,
};
