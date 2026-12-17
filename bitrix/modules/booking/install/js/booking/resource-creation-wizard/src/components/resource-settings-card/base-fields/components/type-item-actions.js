import { BIcon } from 'ui.icon-set.api.vue';
import { Actions, Main } from 'ui.icon-set.api.core';

import '../css/type-item-actions.css';

// @vue/component
export const TypeItemActions = {
	name: 'TypeItemActions',
	components: {
		BIcon,
	},
	props: {
		typeId: {
			type: Number,
			required: true,
		},
		editing: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['startEdit', 'remove', 'confirmEdit', 'cancelEdit'],
	setup(): Object
	{
		return {
			Actions,
			Main,
		};
	},
	methods: {
		startEdit(): void
		{
			this.$emit('startEdit', this.typeId);
		},
		remove(): void
		{
			this.$emit('remove', this.typeId);
		},
		confirmEdit(): void
		{
			this.$emit('confirmEdit', this.typeId);
		},
		cancelEdit(): void
		{
			this.$emit('cancelEdit', this.typeId);
		},
	},
	// `mousedown` is prevented on the confirm and cancel icons: the blur of the input saves the name, and without it
	// the cancel would save the very text it is asked to throw away.
	template: `
		<div
			class="booking--rcw--type-item-actions"
			:class="{ '--editing': editing }"
			data-element="brcw-type-item-actions"
		>
			<template v-if="editing">
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-confirm"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_CONFIRM')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_CONFIRM')"
					@mousedown.prevent
					@click.stop.prevent="confirmEdit"
					@keydown.enter.stop.prevent="confirmEdit"
					@keydown.space.stop.prevent="confirmEdit"
				>
					<BIcon :name="Main.CHECK" :size="20"/>
				</span>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-cancel"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_CANCEL')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_CANCEL')"
					@mousedown.prevent
					@click.stop.prevent="cancelEdit"
					@keydown.enter.stop.prevent="cancelEdit"
					@keydown.space.stop.prevent="cancelEdit"
				>
					<BIcon :name="Actions.CROSS_60" :size="20"/>
				</span>
			</template>
			<template v-else>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-rename"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_RENAME')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_RENAME')"
					@click.stop.prevent="startEdit"
					@keydown.enter.stop.prevent="startEdit"
					@keydown.space.stop.prevent="startEdit"
				>
					<BIcon :name="Actions.PENCIL_40" :size="20"/>
				</span>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-remove"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_DELETE')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_DELETE')"
					@click.stop.prevent="remove"
					@keydown.enter.stop.prevent="remove"
					@keydown.space.stop.prevent="remove"
				>
					<BIcon :name="Actions.CROSS_30" :size="20"/>
				</span>
			</template>
		</div>
	`,
};
