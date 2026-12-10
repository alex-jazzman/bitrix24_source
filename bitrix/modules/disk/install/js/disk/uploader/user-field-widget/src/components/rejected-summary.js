import { Loc } from 'main.core';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';

import type { UploaderFileInfo } from 'ui.uploader.core';

import { FORMAT_ERROR_CODE, QUOTA_ERROR_CODE } from '../const';

import './css/rejected-summary.css';

type RejectionReason = {
	code: string,
	phrases: { title: string, description: string, count: string },
	testIds: { card: string, title: string, description: string, count: string },
};

type RejectionRow = {
	code: string,
	title: string,
	description: string,
	countText: string,
	testIds: { card: string, title: string, description: string, count: string },
};

/**
 * The reasons the card speaks of, in the order it puts them.
 *
 * A reason is a row of the card of its own - its own words and its own count - and a batch refused
 * for both reasons shows both rows: one refusal never stands for the other. Everything else a file
 * may be refused for is left to the row of that file alone; the card names only what the company
 * itself put in the way of the upload.
 *
 * Every phrase key is written out whole. A key put together from parts is found by no search over
 * the sources, and the report of unused phrases would call all six of them dead.
 */
const REASONS: RejectionReason[] = [
	{
		code: FORMAT_ERROR_CODE,
		phrases: {
			title: 'DISK_UF_WIDGET_FORMAT_REJECTED_TITLE',
			description: 'DISK_UF_WIDGET_FORMAT_REJECTED_DESC',
			count: 'DISK_UF_WIDGET_FORMAT_REJECTED_COUNT',
		},
		testIds: {
			card: 'disk-uploader-format-error-card',
			title: 'disk-uploader-format-error-title',
			description: 'disk-uploader-format-error-desc',
			count: 'disk-uploader-format-error-count',
		},
	},
	{
		code: QUOTA_ERROR_CODE,
		phrases: {
			title: 'DISK_UF_WIDGET_QUOTA_REJECTED_TITLE',
			description: 'DISK_UF_WIDGET_QUOTA_REJECTED_DESC',
			count: 'DISK_UF_WIDGET_QUOTA_REJECTED_COUNT',
		},
		testIds: {
			card: 'disk-uploader-quota-error-card',
			title: 'disk-uploader-quota-error-title',
			description: 'disk-uploader-quota-error-desc',
			count: 'disk-uploader-quota-error-count',
		},
	},
];

/**
 * Files of a batch refused by the company, counted by reason in one place above the list.
 *
 * The refusals are read off the items themselves, not off a counter of our own: the error events
 * of the uploader put the error of a file into its state before the widget hears of them, so the
 * items already hold the whole answer. A counter kept aside would part with the list the moment a
 * refused file is taken out of it.
 */
// @vue/component
export const RejectedSummary: BitrixVueComponentProps = {
	name: 'DiskUserFieldRejectedSummary',
	components: {
		Alert,
		HeadlineXs,
		TextXs,
	},
	props: {
		items: {
			type: Array,
			default: (): UploaderFileInfo[] => [],
		},
	},
	setup(): Object
	{
		return { AlertDesign };
	},
	computed: {
		rows(): RejectionRow[]
		{
			return REASONS
				.map((reason: RejectionReason): ?RejectionRow => {
					return makeRow(reason, countRejections(this.items, reason.code));
				})
				.filter((row: ?RejectionRow): boolean => row !== null)
			;
		},
	},
	// The card arrives with its text already in place, and a live region inserted together with its
	// content is announced by no means every reader. So the region is the root and stays in the
	// markup empty: an empty div costs the panel nothing, the card keeps its own spacing.
	// The alert lays its content out as one text, so the parts of the card stay inline elements.
	template: `
		<div role="status">
			<Alert
				v-if="rows.length > 0"
				class="disk-user-field-rejected-summary"
				:design="AlertDesign.tintedAlert"
				data-testid="disk-uploader-rejected-summary-box"
			>
				<span
					v-for="row in rows"
					:key="row.code"
					class="disk-user-field-rejected-summary__body"
					:data-testid="row.testIds.card"
				>
					<HeadlineXs
						tag="span"
						class="disk-user-field-rejected-summary__title"
						:data-testid="row.testIds.title"
					>{{ row.title }}</HeadlineXs>
					<TextXs
						tag="span"
						class="disk-user-field-rejected-summary__description"
						:data-testid="row.testIds.description"
					>{{ row.description }}</TextXs>
					<TextXs
						tag="span"
						class="disk-user-field-rejected-summary__count"
						:data-testid="row.testIds.count"
					>{{ row.countText }}</TextXs>
				</span>
			</Alert>
		</div>
	`,
};

export function countRejections(items: UploaderFileInfo[], code: string): number
{
	return items.filter((item: UploaderFileInfo): boolean => item.error?.code === code).length;
}

function makeRow(reason: RejectionReason, count: number): ?RejectionRow
{
	if (count === 0)
	{
		return null;
	}

	return {
		code: reason.code,
		title: phrase(reason.phrases.title),
		description: phrase(reason.phrases.description),
		countText: phrase(reason.phrases.count, { '#count#': String(count) }),
		testIds: reason.testIds,
	};
}

function phrase(code: string, replacements?: { [key: string]: string }): string
{
	return Loc.getMessage(code, replacements) ?? '';
}
