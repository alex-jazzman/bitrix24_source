import { TagSelector } from 'ui.entity-selector';

import { Core } from 'im.v2.application.core';
import { SelectorEntity } from 'im.v2.const';

import '../../css/managers.css';

// @vue/component
export const ManagersSelector = {
	props:
	{
		managerIds: {
			type: Array,
			required: true,
		},
	},
	emits: ['managersChange'],
	computed:
	{
		currentUserId(): number
		{
			return Core.getUserId();
		},
	},
	created()
	{
		const preselectedItems = this.managerIds.map((userId: number) => {
			return [SelectorEntity.user, userId];
		});

		this.membersSelector = new TagSelector({
			maxHeight: 99,
			placeholder: '',
			addButtonCaption: this.loc('IM_CREATE_CHAT_RIGHTS_SECTION_ADD_MANAGERS_MSGVER_1'),
			addButtonCaptionMore: this.loc('IM_CREATE_CHAT_RIGHTS_SECTION_ADD_MANAGERS_MSGVER_1'),
			showCreateButton: false,
			dialogOptions: {
				enableSearch: false,
				context: 'IM_CHAT_CREATE',
				entities: [
					{ id: SelectorEntity.user },
					{ id: SelectorEntity.department },
				],
				preselectedItems,
			},
			events: {
				onAfterTagAdd: (event) => {
					const selector = event.getTarget();
					this.$emit('managersChange', selector.getTags().map((tag) => tag.id));
				},
				onAfterTagRemove: (event) => {
					const selector = event.getTarget();
					this.$emit('managersChange', selector.getTags().map((tag) => tag.id));
				},
			},
		});
	},
	mounted()
	{
		this.membersSelector.renderTo(this.$refs.managers);
	},
	beforeUnmount()
	{
		this.membersSelector.getDialog()?.destroy();
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-chat-forms-sections-managers__container" ref="managers"></div>
	`,
};
