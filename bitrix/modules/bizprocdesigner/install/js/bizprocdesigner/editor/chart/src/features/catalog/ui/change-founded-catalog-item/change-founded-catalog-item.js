import { mapActions } from 'ui.vue3.pinia';
import {
	CatalogItem,
	useCatalogStore,
	getDragItemSlotName, type GetDragItemSlotName,
} from '../../../../entities/catalog';

// @vue/component
export const ChangeFoundedCatalogItem = {
	name: 'ChangeFoundedCatalogItem',
	components: {
		CatalogItem,
	},
	props: {
		/** @type CatalogMenuItem */
		item: {
			type: Object,
			required: true,
		},
		dragDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['addNode'],
	setup(): { [string]: GetDragItemSlotName }
	{
		return {
			getDragItemSlotName,
		};
	},
	methods: {
		...mapActions(useCatalogStore, [
			'changeCurrentGroup',
			'showFoundedGroupItems',
			'setHighlightedItem',
		]),
		onChangeItem(): void
		{
			this.changeCurrentGroup(this.item.parentGroup);
			this.showFoundedGroupItems();
			this.setHighlightedItem(this.item.id);
		},
	},
	template: `
		<CatalogItem
			:item="item"
			:dragDisabled="dragDisabled"
			@dblclick="onChangeItem"
			@keydown.enter.stop.prevent="$emit('addNode', item)"
		>
			<template #[getDragItemSlotName(item.type)]="{ item }">
				<slot
					:name="getDragItemSlotName(item.type)"
					:item="item"
				/>
			</template>
		</CatalogItem>
	`,
};
