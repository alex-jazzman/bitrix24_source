import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { Event, Type, ZIndexManager } from 'main.core';

import { PlaybackSurface, StickerType } from 'im.v2.const';

import { AnimatedSticker } from '../animated-sticker/animated-sticker';

import './sticker-preview.css';

import type { ImModelSticker } from 'im.v2.model';

const PLACEHOLDER_ICON_SIZE = 128;

// @vue/component
export const StickerPreview = {
	name: 'StickerPreview',
	components: { AnimatedSticker, BIcon },
	props: {
		sticker: {
			type: Object,
			required: true,
		},
	},
	emits: ['close'],
	data(): Object
	{
		return {
			failed: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		PlaybackSurface: () => PlaybackSurface,
		PLACEHOLDER_ICON_SIZE: () => PLACEHOLDER_ICON_SIZE,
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
			return this.isAnimated && !this.failed;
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
	},
	watch: {
		// the view follows the cursor across the grid, and a refusal belongs to the file that was
		// refused: the sticker moved onto starts with a clean slate
		sticker()
		{
			this.failed = false;
		},
	},
	mounted()
	{
		Event.bind(document, 'mouseup', this.onMouseUp);
		ZIndexManager.register(this.$refs['preview-overlay']);
		ZIndexManager.bringToFront(this.$refs['preview-overlay']);
	},
	beforeUnmount()
	{
		ZIndexManager.unregister(this.$refs['preview-overlay']);
		Event.unbind(document, 'mouseup', this.onMouseUp);
	},
	methods: {
		onMouseUp()
		{
			this.$emit('close');
		},
		// a refusal only turns the view into a frame
		onPlaybackFailed()
		{
			this.failed = true;
		},
	},
	template: `
		<Teleport to="body">
			<div class="bx-im-sticker-preview__overlay" ref="preview-overlay">
				<div class="bx-im-sticker-preview__container">
					<AnimatedSticker
						v-if="isPlaying"
						:uri="stickerItem.uri"
						:frameUri="stickerItem.previewUri"
						:surface="PlaybackSurface.preview"
						class="bx-im-sticker-preview__image"
						@playbackFailed="onPlaybackFailed"
					/>
					<img
						v-else-if="hasFrameUri"
						:src="frameUri"
						alt=""
						draggable="false"
						class="bx-im-sticker-preview__image"
					/>
					<BIcon
						v-else
						:name="OutlineIcons.STICKER"
						:size="PLACEHOLDER_ICON_SIZE"
						color="var(--ui-color-base-2)"
					/>
				</div>
			</div>
		</Teleport>
	`,
};
