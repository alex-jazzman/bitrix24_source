import { BaseMessage } from 'im.v2.component.message.base';
import { MessageHeader, MessageStatus, ReactionList, TextContent } from 'im.v2.component.message.elements';
import { Parser } from 'im.v2.lib.parser';
import { type ImModelMessage } from 'im.v2.model';

import './css/network-sticker.css';

const STICKER_MAX_SIZE = 166;

// @vue/component
export const NetworkStickerMessage = {
	name: 'NetworkStickerMessage',
	components: { BaseMessage, MessageStatus, MessageHeader, ReactionList, TextContent },
	props:
	{
		item: {
			type: Object,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	computed:
	{
		message(): ImModelMessage
		{
			return this.item;
		},
		stickerParams(): { uri?: string, width?: number, height?: number, hasText?: boolean }
		{
			return this.message.componentParams ?? {};
		},
		// The network path drops REPLY_ID, so the message text is the only carrier of the author's own
		// text. Without hasText it holds a service placeholder that must not be shown.
		hasText(): boolean
		{
			return Boolean(this.stickerParams.hasText);
		},
		formattedText(): string
		{
			return Parser.decodeMessage(this.message);
		},
		imageUri(): string
		{
			return this.stickerParams.uri ?? '';
		},
		hasStickerUri(): boolean
		{
			return this.imageUri !== '';
		},
		imageHeightStyles(): { height?: string }
		{
			const { width, height } = this.stickerParams;
			if (!width || !height)
			{
				return {};
			}

			const currentRatio = width / height;
			const finalHeight = Math.min(Math.round(STICKER_MAX_SIZE / currentRatio), STICKER_MAX_SIZE);

			return { height: `${finalHeight}px` };
		},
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
	`,
};
