import { CatalogGroupBackBtn } from '../../../../entities/catalog';

/**
 * The back button of an open group. It only asks to leave: leaving is one path for the button,
 * Escape and ArrowLeft alike, and that path is the widget's - it knows where the keyboard goes once
 * the group is gone.
 */
// @vue/component
export const BackToGroupsBtn = {
	name: 'back-to-groups-btn',
	components: {
		CatalogGroupBackBtn,
	},
	props: {
		groupTitle: {
			type: String,
			default: '',
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['back'],
	template: `
		<CatalogGroupBackBtn
			:groupTitle="groupTitle"
			:collapsed="collapsed"
			@click="$emit('back')"
		>
			<template #icon>
				<slot name="icon"/>
			</template>
		</CatalogGroupBackBtn>
	`,
};
