/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
this.BX.OpenLines.v2.Component = this.BX.OpenLines.v2.Component || {};
(function (exports, im_v2_component_message_base, im_v2_component_message_elements, im_v2_lib_parser) {
	'use strict';

	const STICKER_MAX_SIZE = 166;

	// @vue/component
	const NetworkStickerMessage = {
		name: 'NetworkStickerMessage',
		components: {
			BaseMessage: im_v2_component_message_base.BaseMessage,
			MessageStatus: im_v2_component_message_elements.MessageStatus,
			MessageHeader: im_v2_component_message_elements.MessageHeader,
			ReactionList: im_v2_component_message_elements.ReactionList,
			TextContent: im_v2_component_message_elements.TextContent
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			message() {
				return this.item;
			},
			stickerParams() {
				return this.message.componentParams ?? {};
			},
			// The network path drops REPLY_ID, so the message text is the only carrier of the author's own
			// text. Without hasText it holds a service placeholder that must not be shown.
			hasText() {
				return Boolean(this.stickerParams.hasText);
			},
			formattedText() {
				return im_v2_lib_parser.Parser.decodeMessage(this.message);
			},
			imageUri() {
				return this.stickerParams.uri ?? '';
			},
			hasStickerUri() {
				return this.imageUri !== '';
			},
			imageHeightStyles() {
				const {
					width,
					height
				} = this.stickerParams;
				if (!width || !height) {
					return {};
				}
				const currentRatio = width / height;
				const finalHeight = Math.min(Math.round(STICKER_MAX_SIZE / currentRatio), STICKER_MAX_SIZE);
				return {
					height: `${finalHeight}px`
				};
			}
		},
		template: `
		<BaseMessage
			:dialogId="dialogId"
			:item="item"
			:withBackground="false"
			:afterMessageWidthLimit="false"
		>
			<template #before-message>
				<div class="bx-imol-message-network-sticker__header-container">
					<MessageHeader :item="item" :isOverlay="true" />
				</div>
			</template>
			<TextContent
				v-if="hasText"
				class="bx-imol-message-network-sticker__text"
				:text="formattedText"
			/>
			<div v-if="hasStickerUri" class="bx-imol-message-network-sticker__container">
				<div
					class="bx-imol-message-network-sticker__image"
					:style="imageHeightStyles"
				>
					<img :src="imageUri" alt="" loading="lazy" />
				</div>
				<div class="bx-imol-message-network-sticker__message-status-container">
					<MessageStatus :item="message" :isOverlay="true" />
				</div>
			</div>
			<template #after-message>
				<div class="bx-imol-message-network-sticker__reactions-container">
					<ReactionList
						:messageId="message.id"
						:contextDialogId="dialogId"
						class="bx-imol-message-network-sticker__reactions"
					/>
				</div>
			</template>
		</BaseMessage>
	`
	};

	exports.NetworkStickerMessage = NetworkStickerMessage;

})(this.BX.OpenLines.v2.Component.Message = this.BX.OpenLines.v2.Component.Message || {}, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Lib);
//# sourceMappingURL=network-sticker.bundle.js.map
