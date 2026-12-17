import { Loc } from 'main.core';
// The field wears the `ui-ctl` dress of the wizard.
import 'ui.forms';

import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';

// @vue/component
export const TargetTypeField = {
	name: 'TargetTypeField',
	props: {
		modelValue: {
			type: Number,
			default: null,
		},
		excludeTypeId: {
			type: Number,
			required: true,
		},
		// The removal came back with «the target type is gone»: the store has not heard of it yet,
		// so the mark is put on the field from the outside (ERR-007).
		deleted: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:modelValue'],
	data(): Object
	{
		return {
			isSelectedTypeDeleted: false,
		};
	},
	computed: {
		// The types are already loaded, the field only reads them: no request of its own.
		storedTypes(): Object[]
		{
			return bookingStore.get()?.getters?.[`${Model.ResourceTypes}/get`] ?? [];
		},
		types(): Object[]
		{
			// The server sorts by the collation of the database, the field by the one of the
			// interface language: the orders can differ, and that is accepted in AC-060.
			const collator = new Intl.Collator(Loc.getMessage('LANGUAGE_ID') ?? undefined, { sensitivity: 'base' });

			return this.storedTypes
				.filter((type: Object) => Number(type.id) !== this.excludeTypeId)
				.sort((first: Object, second: Object) => collator.compare(first.name, second.name));
		},
		hasTypes(): boolean
		{
			return this.types.length > 0;
		},
		value(): string
		{
			return this.modelValue === null ? '' : String(this.modelValue);
		},
		// Two roads lead to the same phrase: the store lost the type by a push, or the server
		// refused the transfer because the type had already gone (ERR-007).
		showDeletedError(): boolean
		{
			return this.isSelectedTypeDeleted || this.deleted;
		},
	},
	watch: {
		types(): void
		{
			if (this.modelValue === null || this.hasType(this.modelValue))
			{
				return;
			}

			this.isSelectedTypeDeleted = true;
			this.$emit('update:modelValue', null);
		},
		modelValue(modelValue: number | null): void
		{
			if (modelValue !== null)
			{
				this.isSelectedTypeDeleted = false;
			}
		},
	},
	methods: {
		loc(phrase: string, replacements?: Object): string
		{
			return Loc.getMessage(phrase, replacements);
		},
		hasType(typeId: number): boolean
		{
			return this.types.some((type: Object) => Number(type.id) === typeId);
		},
		itemTitle(type: Object): string
		{
			const resourcesCnt = Number(type.resourcesCnt ?? 0);

			return Loc.getMessagePlural('BRCW_TYPE_TARGET_ITEM_RESOURCES', resourcesCnt, {
				'#NAME#': type.name,
				'#COUNT#': String(resourcesCnt),
			});
		},
		onChange(event: Event): void
		{
			const { value } = event.target;

			this.$emit('update:modelValue', value === '' ? null : Number(value));
		},
	},
	template: `
		<div class="booking--remove-type__target" data-element="brcw-type-target-field">
			<div class="ui-ctl-label-text booking--remove-type__target-label">
				{{ loc('BRCW_TYPE_TARGET_LABEL') }}
			</div>
			<template v-if="hasTypes">
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<select
						class="ui-ctl-element"
						data-element="brcw-type-target-select"
						:value="value"
						@change="onChange"
					>
						<option value="">{{ loc('BRCW_TYPE_TARGET_EMPTY') }}</option>
						<option
							v-for="type of types"
							:key="type.id"
							:value="type.id"
						>{{ itemTitle(type) }}</option>
					</select>
				</div>
				<div
					v-if="showDeletedError"
					class="booking--remove-type__error"
					data-element="brcw-type-target-error"
				>
					{{ loc('BRCW_TYPE_TARGET_ERROR_DELETED') }}
				</div>
			</template>
			<div
				v-else
				class="booking--remove-type__no-target"
				data-element="brcw-type-target-empty"
			>
				{{ loc('BRCW_TYPE_REMOVE_NO_TARGET') }}
			</div>
		</div>
	`,
};
