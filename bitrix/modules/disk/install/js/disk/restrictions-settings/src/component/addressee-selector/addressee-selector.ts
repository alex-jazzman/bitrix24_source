import { Dom, Runtime, Text, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { BInput, InputSize } from 'ui.system.input.vue';

import {
	selectorEntities,
	type SelectorEntity,
	type SelectorItem,
	toAddressee,
	toPreselected,
} from '../../lib/addressee-entity/addressee-entity';
import { type Addressee } from '../../model/format-rule/types';

// The picker weighs about as much as the whole section, so it is sent for at the first press.
const SELECTOR_EXTENSION = 'ui.entity-selector';

const SELECTOR_CONTEXT = 'DISK_RESTRICTIONS_FORMAT_RULE';

type SelectEvent = {
	getData: () => { item: SelectorItem },
};

// The picker as this field asks for it, written out so that it is not named among the dependencies.
type AddresseeDialogOptions = {
	id: string,
	context: string,
	targetNode: HTMLElement,
	entities: SelectorEntity[],
	preselectedItems: [string, number | string][],
	multiple: boolean,
	dropdownMode: boolean,
	hideOnSelect: boolean,
	enableSearch: boolean,
	showAvatars: boolean,
	events: {
		'Item:onSelect': (event: SelectEvent) => void,
		onHide: () => void,
	},
};

type AddresseeDialog = {
	show: () => void,
	destroy: () => void,
};

type SelectorExtension = {
	Dialog: new (options: AddresseeDialogOptions) => AddresseeDialog,
};

/**
 * The field the addressee of a private rule is chosen in: one employee or, where the portal has
 * them, one department or one team. The addressee of a stored rule is not changed, so the field
 * then only shows it.
 *
 * The picker is a window of its own; once it is gone the keyboard comes back to the field.
 */
export const AddresseeSelector = defineComponent({
	name: 'DiskRestrictionsSettingsAddresseeSelector',
	components: {
		BInput,
	},
	props: {
		modelValue: {
			type: Object as PropType<Addressee | null>,
			default: null,
		},
		departmentsAvailable: {
			type: Boolean,
			required: true,
		},
		teamsAvailable: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		// The id the visible label of the editor points at.
		inputId: {
			type: String,
			default: '',
		},
		// What stands under the field - a fault of it - is named to the field.
		describedBy: {
			type: String,
			default: '',
		},
		invalid: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue'],
	// The picker reads through private fields of its own and stays out of the reactive state.
	setup(): {
		InputSize: typeof InputSize,
		selector: AddresseeDialog | null,
		selectorLoading: Promise<SelectorExtension> | null,
		selectorId: string,
		}
	{
		return {
			InputSize,
			selector: null,
			selectorLoading: null,
			selectorId: `disk-restrictions-format-rule-addressee-${Text.getRandom(8).toLowerCase()}`,
		};
	},
	computed: {
		title(): string
		{
			return this.modelValue?.title ?? '';
		},
	},
	mounted(): void
	{
		this.syncFieldState();
	},
	updated(): void
	{
		this.syncFieldState();
	},
	beforeUnmount(): void
	{
		this.selector?.destroy();
		this.selector = null;
	},
	methods: {
		async handlePick(): Promise<void>
		{
			if (this.disabled)
			{
				return;
			}

			const field = this.fieldNode();
			if (field === null)
			{
				return;
			}

			if (this.selector === null)
			{
				await this.buildSelector(field);
			}

			this.selector?.show();
		},
		async buildSelector(field: HTMLElement): Promise<void>
		{
			try
			{
				this.selectorLoading ??= Runtime.loadExtension(SELECTOR_EXTENSION) as unknown as Promise<SelectorExtension>;

				const { Dialog } = await this.selectorLoading;
				if (!document.contains(field))
				{
					return;
				}

				this.selector ??= new Dialog({
					id: this.selectorId,
					context: SELECTOR_CONTEXT,
					targetNode: field,
					entities: selectorEntities({
						departmentsAvailable: this.departmentsAvailable,
						teamsAvailable: this.teamsAvailable,
					}),
					preselectedItems: this.modelValue === null ? [] : [toPreselected(this.modelValue)],
					multiple: false,
					// Departments and teams are chosen from the tree of a tab, employees alone from a list.
					dropdownMode: !this.departmentsAvailable && !this.teamsAvailable,
					hideOnSelect: true,
					enableSearch: true,
					showAvatars: true,
					events: {
						'Item:onSelect': (event: SelectEvent): void => {
							this.applyItem(event.getData().item);
						},
						onHide: (): void => {
							this.focus();
						},
					},
				});
			}
			catch
			{
				this.selectorLoading = null;
			}
		},
		applyItem(item: SelectorItem): void
		{
			const selected = toAddressee(item);
			if (selected === null)
			{
				return;
			}

			// The scope of a department or a team is still chosen in the editor (AC-010).
			this.$emit('update:modelValue', {
				type: selected.type,
				id: selected.id,
				title: selected.title,
				avatar: selected.avatar,
				isAvailable: selected.isAvailable,
			});
		},
		focus(): void
		{
			this.fieldInput()?.focus();
		},
		fieldNode(): HTMLElement | null
		{
			const field = this.$refs.field;

			return Type.isElementNode(field) ? field : null;
		},
		fieldInput(): HTMLInputElement | null
		{
			return this.fieldNode()?.querySelector('input') ?? null;
		},
		// The field of the design system hands nothing written on its own tag down to the input.
		syncFieldState(): void
		{
			const input = this.fieldInput();
			Dom.attr(input, 'id', this.inputId === '' ? null : this.inputId);
			Dom.attr(input, 'aria-haspopup', this.disabled ? null : 'dialog');
			Dom.attr(input, 'aria-invalid', this.invalid ? 'true' : null);
			Dom.attr(input, 'aria-describedby', this.describedBy === '' ? null : this.describedBy);
		},
	},
	template: `
		<div ref="field" class="disk-restrictions-settings-addressee-selector">
			<BInput
				:modelValue="title"
				:size="InputSize.Md"
				:placeholder="loc('DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_PLACEHOLDER')"
				:disabled="disabled"
				readonly
				:dropdown="!disabled"
				stretched
				data-testid="disk-restrictions-rule-addressee-field"
				@click="handlePick"
				@keydown.enter="handlePick"
				@keydown.space.prevent="handlePick"
			/>
		</div>
	`,
});
