import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { TextMd, TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { useLoc } from '../../../../shared/composables';
import './style.css';

const MESSAGE_IDS = Object.freeze({
	insert: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_ITEM_ACTION_INSERT',
	badge: 'BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_STOCK_ITEM_BADGE',
});

/**
 * A row of a stock fragment (DTO-11). The fragment ships with the module and nobody changes it, so the row
 * has no menu at all: the insertion is its only action, and the code of the fragment is what it hands out.
 * A stock fragment has no author either, and its column holds the mark instead.
 */
// @vue/component
export const StockFragmentLibraryItem = {
	name: 'StockFragmentLibraryItem',
	components: {
		Chip,
		TextMd,
		TextSm,
		UiButton,
	},
	props: {
		/** @type StockFragmentListItem */
		item: {
			type: Object,
			required: true,
		},
		/** This very fragment is being added to the canvas right now: the window holds who waits. */
		isInserting: {
			type: Boolean,
			default: false,
		},
		/**
		 * The canvas refuses an insertion right now. Marked and dimmed instead of natively disabled, as in
		 * the row of an employee's fragment: the focus left on the button stays there.
		 */
		isInsertDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['insert'],
	setup(): Object
	{
		return {
			...useLoc(),
			AirButtonStyle,
			ButtonSize,
			ButtonState,
			ChipDesign,
			ChipSize,
			MESSAGE_IDS,
		};
	},
	watch: {
		isInsertDisabled(): void
		{
			this.syncInsertAvailability();
		},
	},
	mounted(): void
	{
		this.syncInsertAvailability();
	},
	methods: {
		/**
		 * UiButton builds its native button imperatively, so an attribute bound in the template never
		 * reaches it and has to be written to the button element on every change.
		 */
		syncInsertAvailability(): void
		{
			this.$refs.insertButton?.button?.setProps({
				'aria-disabled': this.isInsertDisabled ? 'true' : null,
			});
		},
		handleInsert(): void
		{
			if (this.isInsertDisabled)
			{
				return;
			}

			this.$emit('insert', this.item.id);
		},
	},
	template: `
		<tr
			class="bizprocdesigner-fragment-library-stock-item"
			:data-testid="'bizprocdesigner-fragment-library-stock-item-' + item.id"
		>
			<th scope="row">
				<div class="bizprocdesigner-fragment-library-stock-item__name">
					<TextMd wrap="break-words">{{ item.name }}</TextMd>
					<TextSm
						v-if="item.description"
						wrap="break-words"
						class="bizprocdesigner-fragment-library-stock-item__description"
					>
						{{ item.description }}
					</TextSm>
				</div>
			</th>
			<td>
				<Chip
					tabindex="-1"
					:text="getMessage(MESSAGE_IDS.badge)"
					:size="ChipSize.Xs"
					:design="ChipDesign.TintedNoAccent"
				/>
			</td>
			<td><TextMd>{{ item.nodeCount }}</TextMd></td>
			<td>
				<div class="bizprocdesigner-fragment-library-stock-item__actions">
					<UiButton
						ref="insertButton"
						:text="getMessage(MESSAGE_IDS.insert)"
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.FILLED"
						:loading="isInserting"
						:state="isInsertDisabled ? ButtonState.DISABLED : null"
						:dataset="{ testid: 'bizprocdesigner-fragment-library-stock-insert-' + item.id }"
						@click="handleInsert"
					/>
				</div>
			</td>
		</tr>
	`,
};
