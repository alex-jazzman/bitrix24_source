import { Type } from 'main.core';

import {
	MessageStatus,
	ReactionList,
	DefaultMessageContent,
	MessageHeader,
	MessageFooter,
	Reply,
	shouldShowCommentsPanel,
} from 'im.v2.component.message.elements';
import { BaseMessage } from 'im.v2.component.message.base';
import { ChatType } from 'im.v2.const';
import { messageHasError } from 'im.v2.lib.message';

import { MediaContent } from './media-content';

import '../css/media-message.css';

import type { JsonObject } from 'main.core';
import type { ImModelMessage, ImModelChat } from 'im.v2.model';

const MAX_GALLERY_WIDTH = 460;
const MAX_SINGLE_MEDIA_WIDTH = 460;

// @vue/component
export const MediaMessage = {
	name: 'MediaMessage',
	components: {
		ReactionList,
		BaseMessage,
		MessageStatus,
		DefaultMessageContent,
		MessageHeader,
		MessageFooter,
		MediaContent,
		Reply,
	},
	props: {
		item: {
			type: Object,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
		withTitle: {
			type: Boolean,
			default: true,
		},
		containerHeight: {
			type: [Number, null],
			default: 0,
		},
	},
	emits: ['cancelClick'],
	computed:
	{
		message(): ImModelMessage
		{
			return this.item;
		},
		fileIds(): number[]
		{
			return this.message.files;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId);
		},
		hasText(): boolean
		{
			return this.message.text.length > 0;
		},
		hasAttach(): boolean
		{
			return this.message.attach.length > 0;
		},
		hasBuilderBlocks(): boolean
		{
			return this.$store.getters['messages/builder/hasBlocks'](this.message.id);
		},
		hasReply(): boolean
		{
			return this.message.replyId !== 0;
		},
		hasError(): boolean
		{
			return messageHasError(this.message);
		},
		showContextMenu(): boolean
		{
			return this.onlyImage;
		},
		showBottomContainer(): boolean
		{
			// Blocks live in the same container as the caption, so a message whose whole content is
			// blocks needs it too - its own text may well be empty.
			return this.hasText || this.hasAttach || this.hasBuilderBlocks;
		},
		isForward(): boolean
		{
			return Type.isStringFilled(this.message.forward.id);
		},
		// The after-message block is the outside home of the reaction list: with a caption the reactions
		// move into the bubble instead, and with no reactions at all the list draws nothing. An empty
		// block still counted as after-content for BaseMessage, which is what takes the angle off the
		// bubble - so the slot is declared only where it really carries the list, the way a text message
		// declares it only for a keyboard.
		hasExternalReactions(): boolean
		{
			if (this.showBottomContainer)
			{
				return false;
			}

			const reactions = this.$store.getters['messages/reactions/getByMessageId'](this.message.id);

			return Object.keys(reactions?.reactionCounters ?? {}).length > 0;
		},
		// The plate of the thread is drawn inside the bubble and takes its rounding from it, so a media
		// message carrying one needs the bubble - without it the plate hangs under the picture as a bare
		// green strip. The question is asked of the plate that is actually drawn, not of the type of the
		// chat: an empty thread keeps its entry in the time row over the media and needs no bubble.
		hasCommentsPanel(): boolean
		{
			return shouldShowCommentsPanel(this.dialogId, this.message);
		},
		needBackground(): boolean
		{
			// A reply with media (image/gallery) renders without the common bubble — like a sticker reply:
			// the quote is a self-contained chip above the media, the media sits below with no background.
			// The bubble is still needed for a caption/attach (showBottomContainer), a channel post or a forward.
			return this.showBottomContainer || this.isChannelPost || this.isForward || this.hasCommentsPanel;
		},
		isChannelPost(): boolean
		{
			return [ChatType.channel, ChatType.openChannel].includes(this.dialog.type);
		},
		imageContainerStyles(): JsonObject
		{
			let maxWidth = MAX_SINGLE_MEDIA_WIDTH;
			if (this.fileIds.length > 1 || this.hasText)
			{
				maxWidth = MAX_GALLERY_WIDTH;
			}

			return { 'max-width': `${maxWidth}px` };
		},
	},
	methods: {
		onCancel(event)
		{
			this.$emit('cancelClick', event);
		},
	},
	template: `
		<BaseMessage
			:item="item"
			:dialogId="dialogId"
			:withBackground="needBackground"
			:withMediaFrame="true"
		>
			<template #before-message>
				<slot name="before-message"/>
				<Reply
					v-if="hasReply && !isForward"
					class="bx-im-message-image__quote"
					:dialogId="dialogId"
					:replyId="message.replyId"
					:isForward="isForward"
				/>
			</template>
			<div
				class="bx-im-message-image__container"
				:class="{
					'--has-text': hasText,
				}"
				:style="imageContainerStyles"
			>
				<MessageHeader :withTitle="false" :item="item" class="bx-im-message-image__header" />
				<Reply v-if="hasReply && isForward" :dialogId="dialogId" :replyId="message.replyId" :isForward="isForward" />
				<MediaContent
					:item="message"
					:dialogId="dialogId"
					:containerHeight="containerHeight"
					@cancelClick="onCancel"
				/>
				<div v-if="showBottomContainer" class="bx-im-message-image__bottom-container">
					<DefaultMessageContent
						:item="item"
						:dialogId="dialogId"
						:withText="hasText"
						:withAttach="hasAttach"
						:withReply="false"
						:withBuilder="true"
					/>
				</div>
				<MessageFooter :item="item" :dialogId="dialogId" />
			</div>
			<template #after-message v-if="hasExternalReactions">
				<div class="bx-im-message-image__reaction-list-container">
					<ReactionList :messageId="message.id" />
				</div>
			</template>
		</BaseMessage>
	`,
};
