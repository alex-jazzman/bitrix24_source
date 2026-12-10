import { Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { defineComponent } from 'ui.vue3';
import { TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { formatInteger } from '../../lib/format-number/format-number';

import './quota-bulk-bar.css';

// The class of the button of the bar, as the bar itself writes it. The mark beside it is read by
// the tests, and a bar that looked its own button up by that mark would work by their leave.
const REMOVE_BUTTON_CLASS = 'disk-restrictions-settings-quota-bulk-bar__remove';

/**
 * The bar over the list while rows are marked: how many of them, and what can be done to them all
 * at once - their limit changed in the wizard or taken away (AC-012). Both are about the marked
 * rows and nobody else (AC-025).
 *
 * The bar shows up with the first mark and goes with the last one - standing there empty, it would
 * be a row of controls about nothing. Whether the removal is under way is told by the button
 * itself: the same press twice would ask the server for the same thing twice.
 */
export const QuotaBulkBar = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaBulkBar',
	components: {
		TextSm,
		UiButton,
	},
	props: {
		count: {
			type: Number,
			required: true,
		},
		isRemoving: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['editLimit', 'removeLimit'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, removeButtonClass: REMOVE_BUTTON_CLASS };
	},
	computed: {
		// A bare number beside the button would be read as a number of nothing at all.
		countText(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SELECTED', {
				'#COUNT#': formatInteger(this.count),
			}) ?? '';
		},
	},
	/**
	 * The bar is drawn above the list on the first mark, away from the row the keyboard stands on:
	 * a row of controls appearing in silence is a row nobody knows is there.
	 *
	 * The appearance alone is said. Every mark after it is said by the checkbox it was made with,
	 * so a count repeated over each one would double them all, and the number stands here to be
	 * read by whoever comes up to the bar.
	 */
	mounted(): void
	{
		LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_ABOVE_ARIA_ANNOUNCE', {
			'#COUNT#': formatInteger(this.count),
		}) ?? '');
	},
	methods: {
		/**
		 * The press hands the button it landed on over, the way a row hands over the button its
		 * menu was opened by: the bar is taken down with the last mark, and whoever asks about the
		 * keyboard afterwards has nowhere else to learn which node the design system rendered here.
		 *
		 * A ref on the button would give the wrong node - the design system renders its own button
		 * beside the one the template holds and takes that one away - so it is looked up in the bar
		 * by the class the bar writes on it. The class rather than the mark of the tests: the bar
		 * has to work on a page where nobody is testing anything.
		 */
		handleRemove(): void
		{
			this.$emit('removeLimit', this.removeButton());
		},
		removeButton(): HTMLElement | null
		{
			const bar = this.$refs.bar;

			return Type.isElementNode(bar) ? bar.querySelector(`.${REMOVE_BUTTON_CLASS}`) : null;
		},
	},
	template: `
		<div
			ref="bar"
			class="disk-restrictions-settings-quota-bulk-bar"
			role="group"
			:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_ARIA')"
			data-testid="disk-restrictions-quota-bulk-box"
		>
			<TextSm accent data-testid="disk-restrictions-quota-bulk-count">{{ countText }}</TextSm>
			<div class="disk-restrictions-settings-quota-bulk-bar__actions">
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_EDIT')"
					:style="AirButtonStyle.OUTLINE_NO_ACCENT"
					:size="ButtonSize.SMALL"
					:disabled="isRemoving"
					:dataset="{ testid: 'disk-restrictions-quota-bulk-edit-btn' }"
					@click="$emit('editLimit')"
				/>
				<UiButton
					:class="removeButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_REMOVE')"
					:style="AirButtonStyle.TINTED_ALERT"
					:size="ButtonSize.SMALL"
					:loading="isRemoving"
					:dataset="{ testid: 'disk-restrictions-quota-bulk-remove-btn' }"
					@click="handleRemove"
				/>
			</div>
		</div>
	`,
});
