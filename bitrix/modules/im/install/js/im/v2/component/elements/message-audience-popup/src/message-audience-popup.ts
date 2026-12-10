import { defineComponent } from 'ui.vue3';

import { MessengerPopup } from 'im.v2.component.elements.popup';

import { MessageAudienceContent } from './components/message-audience-content';

import './css/message-audience-popup.css';

const POPUP_ID = 'bx-im-message-audience-popup';
// must match the container width in message-audience-popup.css
const POPUP_WIDTH = 302;
const POPUP_GAP = 6;
const MAX_LIST_HEIGHT = 420;
const MIN_LIST_HEIGHT = 5 * 48 + 8;
const VIEWPORT_MARGIN = 16;

// @vue/component
export const MessageAudiencePopup = defineComponent({
	name: 'MessageAudiencePopup',
	components: { MessengerPopup, MessageAudienceContent },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		messageId: {
			type: Number,
			required: true,
		},
		bindElement: {
			type: Object,
			required: true,
		},
	},
	emits: ['close', 'userSelect'],
	setup(): { POPUP_ID: string }
	{
		return { POPUP_ID };
	},
	computed: {
		bindElementRect(): DOMRect
		{
			return this.bindElement.getBoundingClientRect();
		},
		popupDimensions(): { offsetLeft: number, offsetTop: number, listMaxHeight: number }
		{
			const rect = this.bindElementRect;

			const spaceBelowRowTop = window.innerHeight - rect.top - VIEWPORT_MARGIN;
			const listMaxHeight = Math.min(MAX_LIST_HEIGHT, Math.max(spaceBelowRowTop, MIN_LIST_HEIGHT));

			const fitsRight = rect.right + POPUP_GAP + POPUP_WIDTH <= window.innerWidth - VIEWPORT_MARGIN;
			// align the popup top with the menu row top, shifting up when the viewport bottom is close
			const alignedTop = rect.top - POPUP_GAP;
			const maxTop = window.innerHeight - listMaxHeight - VIEWPORT_MARGIN;
			const popupTop = Math.min(alignedTop, maxTop);

			return {
				offsetLeft: fitsRight ? rect.width + POPUP_GAP : -(POPUP_WIDTH + POPUP_GAP),
				offsetTop: popupTop - rect.bottom,
				listMaxHeight,
			};
		},
		config(): Record<string, unknown>
		{
			return {
				bindElement: this.bindElement,
				targetContainer: document.body,
				offsetLeft: this.popupDimensions.offsetLeft,
				offsetTop: this.popupDimensions.offsetTop,
				padding: 0,
				angle: false,
				autoHide: false,
				closeByEsc: false,
			};
		},
	},
	template: `
		<MessengerPopup
			v-slot="{adjustPosition}"
			:config="config"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<MessageAudienceContent
				:dialogId="dialogId"
				:messageId="messageId"
				:adjustPopupFunction="adjustPosition"
				:style="{'--bx-im-message-audience-popup-max-height': popupDimensions.listMaxHeight + 'px'}"
				@close="$emit('close')"
				@userSelect="$emit('userSelect')"
			/>
		</MessengerPopup>
	`,
});
