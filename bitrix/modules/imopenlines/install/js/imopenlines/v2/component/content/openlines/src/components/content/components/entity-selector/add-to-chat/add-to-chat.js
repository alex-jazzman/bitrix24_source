import { type PopupOptions } from 'main.popup';

import { MessengerPopup } from 'im.v2.component.elements.popup';

import { AddToChatContent } from './add-to-chat-content';

import './css/add-to-chat.css';

const POPUP_ID = 'imol-add-to-chat-popup';

// @vue/component
export const AddToChat = {
	name: 'AddToChat',
	components: { MessengerPopup, AddToChatContent },
	props:
	{
		showPopup: {
			type: Boolean,
			required: true,
		},
		bindElement: {
			type: Object,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['close'],
	computed:
	{
		POPUP_ID: () => POPUP_ID,
		config(): PopupOptions
		{
			return {
				titleBar: this.$Bitrix.Loc.getMessage('IMOL_ENTITY_SELECTOR_ADD_TO_CHAT_TITLE'),
				closeIcon: true,
				bindElement: this.bindElement,
				offsetTop: 15,
				offsetLeft: -300,
				padding: 0,
				contentPadding: 0,
				contentBackground: 'var(--ui-color-bg-content-primary)',
				className: 'bx-imol-add-to-chat-entity-selector__popup',
			};
		},
	},
	template: `
		<MessengerPopup
			v-if="showPopup"
			:config="config"
			@close="$emit('close')"
			:id="POPUP_ID"
		>
			<AddToChatContent :dialogId="dialogId" @close="$emit('close')"/>
		</MessengerPopup>
	`,
};
