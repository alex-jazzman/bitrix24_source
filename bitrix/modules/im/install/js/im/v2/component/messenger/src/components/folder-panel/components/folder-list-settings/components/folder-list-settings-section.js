import { Type } from 'main.core';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';

// @vue/component
export const FolderListSettingsSection = {
	name: 'FolderListSettingsSection',
	components: { Text2Xs, TextSm },
	props: {
		title: {
			type: String,
			default: '',
		},
		note: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			required: true,
		},
	},
	computed: {
		hasHeader(): boolean
		{
			return Type.isStringFilled(this.title);
		},
		titleTestId(): string
		{
			return `${this.testId}-title`;
		},
		noteTestId(): string
		{
			return `${this.testId}-note`;
		},
	},
	template: `
		<div class="bx-im-folder-list-section" :data-testid="testId">
			<template v-if="hasHeader">
				<TextSm
					tag="h3"
					accent
					className="bx-im-folder-list-section__title"
					:data-testid="titleTestId"
				>
					{{ title }}
				</TextSm>
				<Text2Xs
					tag="p"
					wrap="break-words"
					className="bx-im-folder-list-section__note"
					:data-testid="noteTestId"
				>
					{{ note }}
				</Text2Xs>
			</template>
			<slot/>
		</div>
	`,
};
