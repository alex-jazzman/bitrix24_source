import { defineComponent, type PropType } from 'ui.vue3';
import { Loc } from 'main.core';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextXs } from 'ui.system.typography.vue';
import { IllustrationName } from 'ui.system.illustration.vue';

import { IssueCard, type IssueCardQueueChip } from 'disk.docked-uploader.internal.component.issue-card';
import { type BizProcValidationError } from 'disk.docked-uploader.internal.infrastructure.service.bizproc-service';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';

/**
 * BizProc block (P3.T4 / P8.T2 / P9.T4): the parameter affordance of the widget in its two
 * states, rendered as a card of the single stack of attention blocks.
 *
 * `fill` is the blocking prompt shown while a pair has no checked set - the files of that
 * pair wait for it (AC-051/096). `change` is its counterpart once a set is in force: the
 * upload is running, and the same drawer opens on the current values so a new version can be
 * saved without stopping anything (AC-078); nothing is wrong there, so that card drops the
 * alert accent. Both actions bubble up (`collect` / `change`); the parent runs the drawer.
 * Server validation errors are listed under the prompt.
 * (SC-012: the "waiting for process" state was dropped - there is no live server trigger,
 * the workflow starts only after the commit is durable.)
 */
export const BizProcBanner = defineComponent({
	name: 'DiskDockedUploaderBizProcBanner',
	components: { IssueCard, UiButton, TextXs },
	props: {
		errors: {
			type: Array as PropType<BizProcValidationError[]>,
			default: () => [],
		},
		// 'fill' while a set is missing, 'change' once one is in force (AC-050/078).
		mode: {
			type: String as PropType<'fill' | 'change'>,
			default: 'fill',
		},
		// "Storage · Folder" of the queue, resolved by the stack.
		meta: {
			type: String,
			default: '',
		},
		// Whether the caption is for a screen reader only - decided by the stack.
		// The chip naming the queue of the block, resolved by the stack.
		queueChips: {
			type: Array as PropType<IssueCardQueueChip[]>,
			default: () => [],
		},
		metaForReader: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['collect', 'change'],
	setup()
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): { collecting: boolean }
	{
		return {
			// The dispatch behind the button opens the drawer and requeues whole groups of
			// rows - a double click must not run it twice. Re-armed by the completion
			// callback the emit carries.
			collecting: false,
		};
	},
	computed: {
		isChange(): boolean
		{
			return this.mode === 'change';
		},
		// A set in force is not an alert: nothing is blocked and nothing needs fixing, so a filled
		// form stands in for the process waiting on its parameters.
		illustration(): string
		{
			return this.isChange ? IllustrationName.FORM__SUCCESS : IllustrationName.AUTOMATION__WARNING;
		},
		tone(): string
		{
			return this.isChange ? 'neutral' : 'alert';
		},
		titleKey(): string
		{
			return this.isChange
				? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE_TITLE'
				: 'DISK_DOCKED_UPLOADER_BIZPROC_TITLE';
		},
		textKey(): string
		{
			return this.isChange
				? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE_TEXT'
				: 'DISK_DOCKED_UPLOADER_BIZPROC_TEXT';
		},
		buttonTextKey(): string
		{
			return this.isChange
				? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE'
				: 'DISK_DOCKED_UPLOADER_BIZPROC_FILL';
		},
		// ui.vue3.components.button hands its dataset to ui.buttons once, at construction, and
		// watches only text / state / icons afterwards - a testid switched in place would stay
		// at the value of the mode the banner opened in, while the caption beside it changed.
		// Hence the `mode` key on the button in the template: the transition rebuilds it.
		buttonTestId(): string
		{
			return this.isChange
				? 'disk-docked-uploader-bizproc-change-btn'
				: 'disk-docked-uploader-bizproc-fill-btn';
		},
		hasErrors(): boolean
		{
			return this.errors.length > 0;
		},
	},
	watch: {
		// Getting a checked set rewrites the heading, the text and the button of the banner in
		// place (AC-078), and a change of that size has to be heard as well as seen (WCAG 4.1.3):
		// the live-region is fed by queue and element transitions, and this is neither. Polite -
		// the block is lifted and nothing went wrong. A banner that simply opens in one of its
		// two states says nothing: only the change in place is news.
		mode(next: string, previous: string): void
		{
			if (next === 'change' && previous === 'fill')
			{
				A11yAnnouncer.announce(Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_BIZPROC_FILLED') ?? '');
			}
		},
	},
	methods: {
		handleCollect(): void
		{
			if (this.collecting)
			{
				return;
			}

			this.collecting = true;
			this.$emit(this.isChange ? 'change' : 'collect', () => {
				this.collecting = false;
			});
		},
	},
	template: `
		<IssueCard
			testId="disk-docked-uploader-bizproc-banner"
			nodePrefix="disk-docked-uploader-bizproc"
			:illustration="illustration"
			:tone="tone"
			:title="loc(titleKey)"
			:text="loc(textKey)"
			:meta="meta"
			:queueChips="queueChips"
			:metaForReader="metaForReader"
		>
			<template v-if="hasErrors" #extra>
				<span
					v-for="(error, index) in errors"
					:key="index"
					:data-testid="'disk-docked-uploader-bizproc-error-' + index"
				>
					<TextXs className="disk-docked-uploader-text --error">{{ error.message }}</TextXs>
				</span>
			</template>
			<template #actions>
				<UiButton
					:key="mode"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc(buttonTextKey)"
					:disabled="collecting"
					:dataset="{ testid: buttonTestId }"
					@click="handleCollect"
				/>
			</template>
		</IssueCard>
	`,
});
