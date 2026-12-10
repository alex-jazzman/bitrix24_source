import { Dom, Loc, Text } from 'main.core';
import { Dialog, type EntityOptions, type Item } from 'ui.entity-selector';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { type SelectorItemId } from '../const';

const SELECTOR_WIDTH = 425;
const SELECTOR_HEIGHT = 363;

/** The word on the button is the same in both fields of the form; the name spoken over it is not. */
const SELECT_PHRASE = 'SIGN_B2E_HAND_OUT_FIELD_SELECT';
const ADD_PHRASE = 'SIGN_B2E_HAND_OUT_FIELD_ADD';

/** One chosen entity as the field draws it: the chip, and the item of the selector standing behind it. */
export type SelectorFieldChip = {
	key: string,
	text: string,
	itemId: SelectorItemId,
};

/**
 * A field of the form that is filled from a selector: the label, the chips of what is already chosen and
 * the button opening the selector next to them.
 *
 * Both fields of the hand-out are this one component. They differ in the entities the selector offers, in
 * the phrases they are named by and in what a chip says - all of it arrives as properties, and the
 * selection travels back as one event. The behaviour around it is the same in both and is written once:
 * anything corrected in a field - the name of the button for a screen reader, the focus after a chip is
 * taken away - is corrected in both at once, which is exactly what the two copies of it did not do.
 */
export const SelectorField = defineComponent({
	name: 'SignB2eHandOutSelectorField',
	components: {
		Chip,
		TextSm,
		UiButton,
	},
	props: {
		/** Names the field in the markup; the button of the field is marked by it too. */
		testId: {
			type: String,
			required: true,
		},
		selectorContext: {
			type: String,
			required: true,
		},
		entities: {
			type: Array as PropType<EntityOptions[]>,
			required: true,
		},
		preselected: {
			type: Array as PropType<SelectorItemId[]>,
			required: true,
		},
		chips: {
			type: Array as PropType<SelectorFieldChip[]>,
			required: true,
		},
		labelPhrase: {
			type: String,
			required: true,
		},
		selectorAriaPhrase: {
			type: String,
			required: true,
		},
		/** Names of the button for a screen reader: for an empty field and for a filled one. */
		selectAriaPhrase: {
			type: String,
			required: true,
		},
		addAriaPhrase: {
			type: String,
			required: true,
		},
	},
	emits: ['change'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, ChipDesign, ChipSize };
	},
	data(): { selector: Dialog | null, labelId: string }
	{
		return {
			selector: null,
			labelId: `${this.testId}-label-${Text.getRandom()}`,
		};
	},
	computed: {
		/** An empty field asks to choose, a filled one to add to what already stands in it. */
		addButtonText(): string
		{
			return Loc.getMessage(this.chips.length === 0 ? SELECT_PHRASE : ADD_PHRASE) ?? '';
		},
		/**
		 * Both fields carry a button reading the same word, so the name of this one says which of the two
		 * it is. The word on the button opens the name, so what is heard still starts with what is seen.
		 */
		addButtonAriaLabel(): string
		{
			return Loc.getMessage(
				this.chips.length === 0 ? this.selectAriaPhrase : this.addAriaPhrase,
			) ?? '';
		},
	},
	watch: {
		addButtonAriaLabel(): void
		{
			this.applyAddButtonLabel();
		},
		/**
		 * A chosen entity adds its chip to the field, and the field grows under the selector left open:
		 * the selector is told where the field stands now, or it keeps hanging where the field used to end.
		 */
		async chips(): Promise<void>
		{
			await this.$nextTick();
			this.selector?.adjustPosition();
		},
	},
	async mounted(): Promise<void>
	{
		// the selector is a class instance: a reactive proxy over it breaks the private state it keeps
		this.selector = markRaw(new Dialog({
			// the list hangs on the whole field: the button it opens from is the last item of a row that
			// wraps, and every chip added pushes that button - and the list bound to it - out of the window
			targetNode: this.$refs.field as HTMLElement,
			context: this.selectorContext,
			entities: this.entities,
			preselectedItems: this.preselected,
			ariaLabel: Loc.getMessage(this.selectorAriaPhrase) ?? '',
			width: SELECTOR_WIDTH,
			height: SELECTOR_HEIGHT,
			multiple: true,
			enableSearch: true,
			hideOnDeselect: true,
			events: {
				onLoad: (): void => this.emitSelection(),
				'Item:onSelect': (): void => this.emitSelection(),
				'Item:onDeselect': (): void => this.emitSelection(),
			},
		}));

		// the placeholder of the button wrapper is still in place on the first paint
		await this.$nextTick();
		this.applyAddButtonLabel();
	},
	beforeUnmount(): void
	{
		this.selector?.destroy();
		this.selector = null;
	},
	methods: {
		handleAdd(): void
		{
			this.selector?.show();
		},
		handleRemove(chip: SelectorFieldChip): void
		{
			this.selector?.getItem(chip.itemId)?.deselect();
			// the chip the click landed on is about to leave the document, so the field keeps the focus
			this.getAddButtonNode()?.focus();
		},
		/**
		 * The selection of the selector is the only source of the field: a chip is drawn from it and a
		 * removed chip is a deselected item, so the two never drift apart.
		 */
		emitSelection(): void
		{
			this.$emit('change', this.selector?.getSelectedItems() ?? ([] as Item[]));
		},
		/** The wrapper of the button draws the real one next to its own placeholder and outside its template. */
		getAddButtonNode(): HTMLButtonElement | null
		{
			return (this.$refs.anchor as HTMLElement | undefined)?.querySelector('button') ?? null;
		},
		applyAddButtonLabel(): void
		{
			const button = this.getAddButtonNode();
			if (button !== null)
			{
				Dom.attr(button, 'aria-label', this.addButtonAriaLabel);
			}
		},
	},
	template: `
		<div
			class="sign-b2e-hand-out-field"
			role="group"
			:aria-labelledby="labelId"
			:data-testid="testId"
		>
			<TextSm tag="div" :id="labelId" class="sign-b2e-hand-out-field__label">
				{{ loc(labelPhrase) }}
			</TextSm>
			<div ref="field" class="sign-b2e-hand-out-field__body">
				<Chip
					v-for="chip in chips"
					:key="chip.key"
					:text="chip.text"
					:design="ChipDesign.Outline"
					:size="ChipSize.Md"
					with-clear
					trimmable
					tabindex="-1"
					@clear="handleRemove(chip)"
				/>
				<div ref="anchor" class="sign-b2e-hand-out-field__action">
					<UiButton
						:text="addButtonText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: testId + '-add' }"
						@click="handleAdd"
					/>
				</div>
			</div>
		</div>
	`,
});
