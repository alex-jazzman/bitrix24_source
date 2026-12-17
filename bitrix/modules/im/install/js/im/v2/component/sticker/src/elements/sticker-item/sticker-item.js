import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { Type } from 'main.core';

import { PlaybackSurface, StickerType } from 'im.v2.const';

import 'im.v2.css.classes';

import { AnimatedSticker } from '../animated-sticker/animated-sticker';

import './sticker-item.css';

import type { ImModelSticker } from 'im.v2.model';

// @vue/component
export const StickerItem = {
	name: 'StickerItem',
	components: { AnimatedSticker, BIcon },
	inject: {
		stickersObserver: { default: null },
	},
	props: {
		sticker: {
			type: Object,
			required: true,
		},
		// The sticker itself carries no text, so the name comes from the surface around it.
		label: {
			type: String,
			default: '',
		},
	},
	data(): Object
	{
		return {
			visible: false,
			failed: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		// the pack popup of a sticker message stands level with the picker: both are drawn over the feed
		PlaybackSurface: () => PlaybackSurface,
		stickerItem(): ImModelSticker
		{
			return this.sticker;
		},
		isAnimated(): boolean
		{
			return this.stickerItem.type === StickerType.webm;
		},
		isPlaying(): boolean
		{
			return this.isAnimated && this.visible && !this.failed;
		},
		frameUri(): string
		{
			return this.isAnimated ? this.stickerItem.previewUri : this.stickerItem.uri;
		},
		// an animated sticker may come without a frame, and there is nothing to draw it by until it plays
		hasFrameUri(): boolean
		{
			return Type.isStringFilled(this.frameUri);
		},
		// A label comes only from the emote popup grid, where the item is a gridcell wrapping the button
		// its roving focus lands on. Without a label there is no grid around it - the pack popup of a
		// sticker message - and the item keeps its plain markup.
		isGridCell(): boolean
		{
			return this.label !== '';
		},
	},
	// unlike the feed and the tab strip, the cell needs no watcher on the type: it is only ever built
	// from a sticker already in the store, and the grid keys it by that very sticker
	mounted()
	{
		if (this.isAnimated)
		{
			this.stickersObserver?.observe(this.$el, this.setVisible);
		}
	},
	beforeUnmount()
	{
		if (this.isAnimated)
		{
			this.stickersObserver?.unobserve(this.$el);
		}
	},
	methods: {
		setVisible(isVisible: boolean)
		{
			this.visible = isVisible;
		},
		// the cell draws nothing but its frame from now on
		onPlaybackFailed()
		{
			this.failed = true;
		},
	},
	template: `
		<div
			v-if="isGridCell"
			:data-sticker-id="stickerItem.id"
			:data-sticker-pack-id="stickerItem.packId"
			:data-sticker-pack-type="stickerItem.packType"
			role="gridcell"
			class="bx-im-sticker-item__container"
			data-testid="im-sticker-item"
		>
			<button
				type="button"
				class="bx-im-sticker-item__button --focus-visible"
				tabindex="-1"
				:aria-label="label"
				data-testid="im-sticker-item-btn"
			>
				<AnimatedSticker
					v-if="isPlaying"
					:uri="stickerItem.uri"
					:frameUri="stickerItem.previewUri"
					:surface="PlaybackSurface.picker"
					@playbackFailed="onPlaybackFailed"
				/>
				<img v-else-if="hasFrameUri" :src="frameUri" alt="" loading="lazy" draggable="false" />
				<BIcon v-else :name="OutlineIcons.STICKER" />
			</button>
		</div>
		<div
			v-else
			:data-sticker-id="stickerItem.id"
			:data-sticker-pack-id="stickerItem.packId"
			:data-sticker-pack-type="stickerItem.packType"
			class="bx-im-sticker-item__container --focus-visible"
			data-testid="im-sticker-item"
		>
			<AnimatedSticker
				v-if="isPlaying"
				:uri="stickerItem.uri"
				:frameUri="stickerItem.previewUri"
				:surface="PlaybackSurface.picker"
				@playbackFailed="onPlaybackFailed"
			/>
			<img v-else-if="hasFrameUri" :src="frameUri" alt="" loading="lazy" draggable="false" />
			<BIcon v-else :name="OutlineIcons.STICKER" />
		</div>
	`,
};
