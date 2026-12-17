// The strictness of one condition: its name in the row, the whole choice on hover.
//
// Four levels, each with a paragraph of explanation, cost a screen per condition when they sit in
// the row itself — and every reader pays that price, though few change the level. Moved into a popup
// the same content costs nothing until it is asked for, and there is finally room to read it.
//
// Hover is the way in, not the only one: the trigger is a focusable chip, so click and Enter open it
// too (a touch screen has no hover at all), Esc and a click outside close it. The popup keeps itself
// open while the pointer travels from the chip into it, otherwise the radio buttons inside could
// never be reached.
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { Popup } from 'ui.vue3.components.popup';
import { defineComponent, type PropType } from 'vue';

import { FieldType } from '../../const/field-type';
import { StrictnessTitleLangKey } from '../../const/strictness';
import { StrictnessSelect } from '../strictness-select/strictness-select';
import type { StrictnessValue } from '../../const/strictness';
import type { RuleField } from '../../types';
import './strictness-popover.css';

/**
 * Why this field's level cannot be changed, or an empty string when it can.
 *
 * A field offering a single level is not a field whose choice was taken away — comparing a phone
 * letter-for-letter, or looking for a typo in a two-item dropdown, would answer nothing. The reason
 * differs per group, so the phrase does too. Exported for unit tests: the mapping is the part worth
 * pinning, not the markup around it.
 */
export function fixedReasonLangKey(field: RuleField): string
{
	if (field.allowedStrictness.length > 1)
	{
		return '';
	}

	if (field.type === FieldType.Phone || field.type === FieldType.Email)
	{
		return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_CONTACT';
	}

	if (field.type === FieldType.Requisite)
	{
		return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_REQUISITE';
	}

	if (field.type === FieldType.Link)
	{
		return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LINK';
	}

	if (field.isLowCardinality)
	{
		return 'CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LIST';
	}

	return '';
}

/**
 * The DOM id the popup is given.
 *
 * `Popup` teleports its content into `#<id>`, so the id is read back as a CSS selector — and half
 * the catalog's field ids carry a dot (`FM.PHONE`, `RQ.INN`, `PERSON.FULL_NAME`). Left as it is,
 * `#...-FM.PHONE` parses as "id `...-FM` with class `PHONE`", matches nothing, and the popup opens
 * empty. Anything that is not a word character becomes a dash.
 */
export function popupIdFor(fieldId: string): string
{
	return `crm-duplicate-search-strictness-popup-${fieldId.replaceAll(/\W/g, '-')}`;
}

// Long enough to cross the gap between the chip and the popup without the popup blinking shut,
// short enough that a pointer merely passing over the row does not leave it hanging open.
const CLOSE_DELAY_MS = 220;

type StrictnessPopoverData = {
	isOpen: boolean,
	closeTimerId: number,
};

export const StrictnessPopover = defineComponent({
	name: 'CrmDuplicateSearchStrictnessPopover',

	components: {
		Chip,
		Popup,
		StrictnessSelect,
	},

	props: {
		field: {
			type: Object as PropType<RuleField>,
			required: true,
		},
		modelValue: {
			type: String as PropType<StrictnessValue>,
			required: true,
		},
	},

	emits: ['update:modelValue'],

	setup()
	{
		return {
			chipSize: ChipSize.Sm,
			changeableDesign: ChipDesign.Outline,
			fixedDesign: ChipDesign.OutlineNoAccent,
		};
	},

	data(): StrictnessPopoverData
	{
		// `closeTimerId` is deliberately plain state and never read by the template, so writing it
		// costs no re-render.
		return {
			isOpen: false,
			closeTimerId: 0,
		};
	},

	computed: {
		isChangeable(): boolean
		{
			return this.field.allowedStrictness.length > 1;
		},

		triggerText(): string
		{
			return this.loc(StrictnessTitleLangKey[this.modelValue]);
		},

		reasonLangKey(): string
		{
			return fixedReasonLangKey(this.field);
		},

		/** A locked chip must not promise a change — it opens to explain, not to offer. */
		triggerTitle(): string
		{
			return this.isChangeable
				? this.loc('CRM_DUPLICATE_SEARCH_STRICTNESS_CHANGE')
				: this.loc('CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED')
			;
		},
	},

	beforeUnmount(): void
	{
		this.cancelScheduledClose();
	},

	methods: {
		popupOptions(): Record<string, unknown>
		{
			return {
				id: popupIdFor(this.field.id),
				bindElement: (this.$refs.trigger as { $el: HTMLElement } | undefined)?.$el ?? null,
				className: 'crm-duplicate-search-strictness-popover__popup',
				width: 460,
				offsetTop: 2,
			};
		},

		handlePointerEnter(): void
		{
			this.cancelScheduledClose();
			this.isOpen = true;
		},

		handlePointerLeave(): void
		{
			this.cancelScheduledClose();
			this.closeTimerId = setTimeout((): void => {
				this.isOpen = false;
			}, CLOSE_DELAY_MS);
		},

		/** Keyboard and touch, where there is no pointer to hover with. */
		handleToggle(): void
		{
			this.cancelScheduledClose();
			this.isOpen = !this.isOpen;
		},

		handleClose(): void
		{
			this.cancelScheduledClose();
			this.isOpen = false;
		},

		cancelScheduledClose(): void
		{
			if (this.closeTimerId !== 0)
			{
				clearTimeout(this.closeTimerId);
				this.closeTimerId = 0;
			}
		},

		handleSelect(strictness: StrictnessValue): void
		{
			this.$emit('update:modelValue', strictness);
		},
	},

	template: `
		<span class="crm-duplicate-search-strictness-popover">
			<Chip
				ref="trigger"
				:text="triggerText"
				:size="chipSize"
				:design="isChangeable ? changeableDesign : fixedDesign"
				:dropdown="isChangeable"
				:lock="!isChangeable"
				:data-testid="'crm-duplicate-search-rule-level-trigger-' + field.id"
				:aria-expanded="String(isOpen)"
				:title="triggerTitle"
				@click="handleToggle"
				@mouseenter="handlePointerEnter"
				@mouseleave="handlePointerLeave"
			/>

			<Popup v-if="isOpen" :options="popupOptions()" @close="handleClose">
				<div
					class="crm-duplicate-search-strictness-popover__panel"
					:data-testid="'crm-duplicate-search-rule-level-panel-' + field.id"
					@mouseenter="handlePointerEnter"
					@mouseleave="handlePointerLeave"
				>
					<StrictnessSelect
						:field-id="field.id"
						:allowed="field.allowedStrictness"
						:fixed-reason-lang-key="reasonLangKey"
						:model-value="modelValue"
						@update:model-value="handleSelect"
					/>
				</div>
			</Popup>
		</span>
	`,
});
