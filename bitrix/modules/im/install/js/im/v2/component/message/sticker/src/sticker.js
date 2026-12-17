import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { Type } from 'main.core';

import { PlaybackSurface, StickerType } from 'im.v2.const';
import { BaseMessage } from 'im.v2.component.message.base';
import {
	CompactCommentsPanel,
	MessageHeader,
	MessageStatus,
	ReactionList,
	Reply,
} from 'im.v2.component.message.elements';
import { AnimatedSticker } from 'im.v2.component.sticker';

import { acquireFeedStickersObserver, releaseFeedStickersObserver } from './classes/feed-stickers-observer';
import { PackPopup } from './components/pack-popup/pack-popup';
import { StickerFallback } from './components/sticker-fallback';

import './css/sticker.css';

import type { ImModelMessage, ImModelSticker } from 'im.v2.model';
import type { JsonObject } from 'main.core';

// @vue/component
export const StickerMessage = {
	name: 'StickerMessage',
	components: {
		BaseMessage,
		CompactCommentsPanel,
		MessageStatus,
		ReactionList,
		MessageHeader,
		StickerFallback,
		PackPopup,
		Reply,
		AnimatedSticker,
		BIcon,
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
	},
	data(): JsonObject
	{
		return {
			showPackPopup: false,
			visible: false,
			failed: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		PlaybackSurface: () => PlaybackSurface,
		message(): ImModelMessage
		{
			return this.item;
		},
		hasReply(): boolean
		{
			return this.message.replyId !== 0;
		},
		isForward(): boolean
		{
			return this.$store.getters['messages/isForward'](this.message.id);
		},
		sticker(): ?ImModelSticker
		{
			const sticker = this.$store.getters['stickers/messages/getStickerByMessageId'](this.message.id);

			return this.$store.getters['stickers/get'](sticker);
		},
		stickerUri(): ?string
		{
			return this.sticker?.uri;
		},
		hasStickerUri(): boolean
		{
			return Type.isStringFilled(this.stickerUri);
		},
		isAnimated(): boolean
		{
			return this.sticker?.type === StickerType.webm;
		},
		isPlaying(): boolean
		{
			return this.isAnimated && this.visible && !this.failed;
		},
		frameUri(): ?string
		{
			return this.isAnimated ? this.sticker.previewUri : this.stickerUri;
		},
		// an animated sticker may come without a frame, and there is nothing to draw it by until it plays
		hasFrameUri(): boolean
		{
			return Type.isStringFilled(this.frameUri);
		},
		imageHeightStyles(): {height?: string}
		{
			if (!this.sticker.width || !this.sticker.height)
			{
				return {};
			}

			const STICKER_MAX_SIZE = 166;
			const currentRatio = this.sticker.width / this.sticker.height;
			const reducedHeight = Math.round(STICKER_MAX_SIZE / currentRatio);
			const finalHeight = Math.min(reducedHeight, STICKER_MAX_SIZE);

			return {
				height: `${finalHeight}px`,
			};
		},
	},
	watch: {
		isAnimated()
		{
			this.syncVisibilityWatch();
		},
	},
	created()
	{
		this.stickersObserver = null;
	},
	mounted()
	{
		this.syncVisibilityWatch();
	},
	beforeUnmount()
	{
		this.stopWatchingVisibility();
	},
	methods: {
		// an animated sticker plays only while the message is on screen; the sticker itself may
		// arrive in the store later than the message, hence the same call from the watcher
		syncVisibilityWatch()
		{
			if (!this.isAnimated)
			{
				this.stopWatchingVisibility();

				return;
			}

			if (this.stickersObserver)
			{
				return;
			}

			this.stickersObserver = acquireFeedStickersObserver();
			this.stickersObserver.observe(this.$refs.container, this.setVisible);
		},
		stopWatchingVisibility()
		{
			if (!this.stickersObserver)
			{
				return;
			}

			this.stickersObserver.unobserve(this.$refs.container);
			this.stickersObserver = null;
			this.visible = false;
			releaseFeedStickersObserver();
		},
		setVisible(isVisible: boolean)
		{
			this.visible = isVisible;
		},
		// the message draws nothing but its frame from now on
		onPlaybackFailed()
		{
			this.failed = true;
		},
		onStickerClick()
		{
			if (!this.hasStickerUri)
			{
				return;
			}

			this.showPackPopup = true;
		},
		onClosePopup()
		{
			this.showPackPopup = false;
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
				<div class="bx-im-message-sticker__header-container">
					<MessageHeader :item="item" :isOverlay="true" />
				</div>
			</template>
			<Reply
				v-if="hasReply"
				class="bx-im-message-sticker__reply"
				:dialogId="dialogId"
				:replyId="message.replyId"
				:isForward="isForward"
			/>
			<div class="bx-im-message-sticker__container">
				<div class="bx-im-message-sticker__content" ref="container">
					<div
						v-if="hasStickerUri"
						class="bx-im-message-sticker__image"
						:style="imageHeightStyles"
						@click="onStickerClick"
					>
						<AnimatedSticker
							v-if="isPlaying"
							:uri="stickerUri"
							:frameUri="sticker.previewUri"
							:surface="PlaybackSurface.feed"
							@playbackFailed="onPlaybackFailed"
						/>
						<img v-else-if="hasFrameUri" :src="frameUri" alt="" loading="lazy"/>
						<BIcon v-else :name="OutlineIcons.STICKER" />
					</div>
					<StickerFallback v-else />
					<div class="bx-im-message-sticker__message-status-container">
						<MessageStatus :item="message" :isOverlay="true" />
					</div>
				</div>
				<CompactCommentsPanel :item="message" :dialogId="dialogId" />
			</div>
			<template #after-message>
				<div class="bx-im-message-sticker__reactions-container">
					<ReactionList 
						:messageId="message.id"
						:contextDialogId="dialogId"
						class="bx-im-message-sticker__reactions"
					/>
				</div>
			</template>
			<PackPopup
				v-if="showPackPopup"
				:dialogId="dialogId"
				:packId="sticker.packId"
				:packType="sticker.packType"
				@close="onClosePopup"
			/>
		</BaseMessage>
	`,
};
