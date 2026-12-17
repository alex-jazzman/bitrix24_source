import { Dom, Text, Type } from 'main.core';
import { DateTimeFormat, Timezone } from 'main.date';
import { Outline } from 'ui.icon-set.api.core';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { DatetimeConverter } from 'crm.timeline.tools';

import { Action } from '../../action';

const ROW_STYLE = Object.freeze({
	display: 'flex',
	flexWrap: 'wrap',
	alignItems: 'center',
	gap: 'var(--ui-space-inline-xs, 6px)',
	minWidth: 0,
});

// A long link is cut with an ellipsis: the copy action copies it in full.
const URL_STYLE = Object.freeze({
	flex: '0 1 auto',
	minWidth: 0,
	overflow: 'hidden',
	textOverflow: 'ellipsis',
	whiteSpace: 'nowrap',
});

type ExpiryTemplates = {
	today: string,
	tomorrow: string,
	other: string,
};

// The text of a template goes into a format of main.date as a literal, around the time of #TIME#.
function toTimeFormat(template: string, timeFormat: string): string
{
	if (!Type.isStringFilled(template))
	{
		return '';
	}

	return template
		.split('#TIME#')
		.map((part: string): string => (part === '' ? '' : `{{${part}}}`))
		.join(timeFormat)
	;
}

export const SyncGuestLinkAction = Object.freeze({
	GET: 'Activity:Sync:GetGuestLink',
	COPY: 'Activity:Sync:CopyGuestLink',
});

// @vue/component
export const SyncGuestLink = {
	name: 'SyncGuestLink',

	components: {
		UiButton,
	},

	props: {
		activityId: {
			type: Number,
			required: true,
		},
		title: {
			type: String,
			default: '',
		},
		getLinkText: {
			type: String,
			default: '',
		},
		expiresAtTemplate: {
			type: String,
			default: '',
		},
		expiresTodayTemplate: {
			type: String,
			default: '',
		},
		expiresTomorrowTemplate: {
			type: String,
			default: '',
		},
		expiredText: {
			type: String,
			default: '',
		},
		copyAriaLabel: {
			type: String,
			default: '',
		},
		copyErrorText: {
			type: String,
			default: '',
		},
		copiedTemplate: {
			type: String,
			default: '',
		},
		copiedTodayTemplate: {
			type: String,
			default: '',
		},
		copiedTomorrowTemplate: {
			type: String,
			default: '',
		},
	},

	data(): Object
	{
		return {
			url: '',
			expiresAt: null,
			isExpired: false,
			isLoading: false,
			expiredTextId: `crm-timeline-sync-guest-link-expired-${Text.getRandom()}`,
		};
	},

	computed: {
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		Outline: () => Outline,
		rowStyle: () => ROW_STYLE,
		urlStyle: () => URL_STYLE,

		expiresText(): string
		{
			return this.formatExpiry(this.expiresAt, {
				today: this.expiresTodayTemplate,
				tomorrow: this.expiresTomorrowTemplate,
				other: this.expiresAtTemplate,
			});
		},
	},

	created(): void
	{
		this.isFocusRequested = false;
	},

	methods: {
		showLink(url: string, expiresAt: ?string): void
		{
			const shouldFocus = this.shouldKeepFocus();

			this.url = url;
			this.expiresAt = expiresAt;
			this.isExpired = false;
			this.isLoading = false;

			if (shouldFocus)
			{
				void this.$nextTick(() => this.getButtonElement('copyButton')?.focus());
			}
		},

		showExpired(): void
		{
			const shouldFocus = this.shouldKeepFocus();

			this.url = '';
			this.expiresAt = null;
			this.isExpired = true;
			this.isLoading = false;

			void this.$nextTick(() => {
				const button = this.getButtonElement('getButton');
				Dom.attr(button, 'aria-describedby', this.expiredTextId);
				if (shouldFocus)
				{
					button?.focus();
				}
			});
		},

		setLoading(isLoading: boolean): void
		{
			const shouldFocus = !isLoading && this.shouldKeepFocus();

			this.isLoading = isLoading;

			if (shouldFocus)
			{
				void this.$nextTick(() => this.getButtonElement('getButton')?.focus());
			}
		},

		reset(): void
		{
			this.isFocusRequested = false;
			Dom.attr(this.getButtonElement('getButton'), 'aria-describedby', null);
			this.url = '';
			this.expiresAt = null;
			this.isExpired = false;
			this.isLoading = false;
		},

		getLink(): void
		{
			if (!this.isLoading)
			{
				this.isFocusRequested = this.hasFocusWithin();
				this.emitAction(SyncGuestLinkAction.GET);
			}
		},

		copyLink(): void
		{
			this.emitAction(SyncGuestLinkAction.COPY);
		},

		getCopiedText(expiresAt: ?string): string
		{
			return this.formatExpiry(expiresAt, {
				today: this.copiedTodayTemplate,
				tomorrow: this.copiedTomorrowTemplate,
				other: this.copiedTemplate,
			});
		},

		// Today and tomorrow are told by the intervals of main.date in the time zone of the user.
		formatExpiry(expiresAt: ?string, templates: ExpiryTemplates): string
		{
			const timestamp = Type.isStringFilled(expiresAt) ? Date.parse(expiresAt) : Number.NaN;
			if (Number.isNaN(timestamp) || !Type.isStringFilled(templates.other))
			{
				return '';
			}

			const datetime = DatetimeConverter.createFromServerTimestamp(timestamp / 1000).toUserTime();
			const timeFormat = DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
			const relativeText = DateTimeFormat.format(
				[
					['today', toTimeFormat(templates.today, timeFormat)],
					['tomorrow', toTimeFormat(templates.tomorrow, timeFormat)],
					['', ''],
				],
				datetime.getValue(),
				Timezone.UserTime.getDate(),
			).replaceAll('\\', '');
			if (relativeText !== '')
			{
				return relativeText;
			}

			return templates.other.replace('#DATE#', datetime.toDatetimeString({ delimiter: ', ' }));
		},

		// The focused action is replaced on a state change: the focus follows it to the new action,
		// unless it has already gone outside the block (a background update, a menu action).
		shouldKeepFocus(): boolean
		{
			const isFocusRequested = this.isFocusRequested;
			this.isFocusRequested = false;

			const activeElement = document.activeElement;
			const isFocusLost = !activeElement || activeElement === document.body;

			return this.hasFocusWithin() || (isFocusRequested && isFocusLost);
		},

		hasFocusWithin(): boolean
		{
			return Boolean(this.$el?.contains(document.activeElement));
		},

		getButtonElement(ref: string): ?HTMLElement
		{
			return this.$refs[ref]?.button?.getContainer() ?? null;
		},

		emitAction(action: string): void
		{
			void new Action({
				type: 'jsEvent',
				value: action,
				actionParams: { activityId: this.activityId },
			}).execute(this);
		},
	},

	template: `
		<div
			class="crm-timeline__sync-guest-link"
			:style="rowStyle"
			data-testid="crm-timeline-sync-guest-link"
		>
			<span class="crm-timeline__text-block --color-base-70">{{ title }}</span>
			<template v-if="url">
				<span
					class="crm-timeline__text-block"
					:style="urlStyle"
					:title="url"
					data-testid="crm-timeline-sync-guest-link-url"
				>{{ url }}</span>
				<span
					v-if="expiresText"
					class="crm-timeline__text-block --color-base-70"
					data-testid="crm-timeline-sync-guest-link-expires"
				>{{ expiresText }}</span>
				<UiButton
					ref="copyButton"
					:text="copyAriaLabel"
					:leftIcon="Outline.COPY"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:dataset="{ testid: 'crm-timeline-sync-guest-link-copy' }"
					collapsed
					@click="copyLink"
				/>
			</template>
			<template v-else>
				<span
					v-if="isExpired"
					:id="expiredTextId"
					class="crm-timeline__text-block --color-base-70"
					data-testid="crm-timeline-sync-guest-link-expired"
				>{{ expiredText }}</span>
				<UiButton
					ref="getButton"
					:text="getLinkText"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.OUTLINE"
					:loading="isLoading"
					:dataset="{ testid: 'crm-timeline-sync-guest-link-get' }"
					@click="getLink"
				/>
			</template>
		</div>
	`,
};
