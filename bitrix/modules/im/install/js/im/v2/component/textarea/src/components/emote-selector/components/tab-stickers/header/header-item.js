import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { PlaybackSurface, StickerType } from 'im.v2.const';
import { StickerManager } from 'im.v2.lib.sticker';
import { AnimatedSticker } from 'im.v2.component.sticker';

import '../css/header-item.css';

import type { ImModelSticker, ImModelStickerPack } from 'im.v2.model';

// @vue/component
export const HeaderItem = {
	name: 'HeaderItem',
	components: { BIcon, AnimatedSticker },
	inject: {
		stickersObserver: { default: null },
	},
	props: {
		pack: {
			type: Object,
			required: true,
		},
		isActive: {
			type: Boolean,
			required: true,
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
		PlaybackSurface: () => PlaybackSurface,
		packItem(): ImModelStickerPack
		{
			return this.pack;
		},
		isRecentPack(): boolean
		{
			return StickerManager.isRecentPack(this.packItem);
		},
		packName(): string
		{
			return this.packItem.name;
		},
		coverSticker(): ?ImModelSticker
		{
			return this.$store.getters['stickers/getPackCoverSticker']({
				id: this.packItem.id,
				type: this.packItem.type,
			});
		},
		isAnimatedCover(): boolean
		{
			return this.coverSticker?.type === StickerType.webm;
		},
		// an animated pack is represented by the frame of its cover, a static one by the cover itself
		packCover(): string
		{
			if (!this.coverSticker)
			{
				return '';
			}

			return this.isAnimatedCover ? this.coverSticker.previewUri : this.coverSticker.uri;
		},
		isPlaying(): boolean
		{
			return this.isAnimatedCover && this.visible && !this.failed;
		},
	},
	watch: {
		// a refusal belongs to the file that was refused: a new cover starts with a clean slate
		coverSticker()
		{
			this.failed = false;
			this.syncVisibilityWatch();
		},
	},
	mounted()
	{
		this.syncVisibilityWatch();
	},
	beforeUnmount()
	{
		this.stickersObserver?.unobserve(this.$el);
	},
	methods: {
		// only a tab that has something to play takes a place in the observation; the cover sticker
		// may reach the store later than the tab, hence the same call from the watcher
		syncVisibilityWatch()
		{
			if (!this.isAnimatedCover)
			{
				this.stickersObserver?.unobserve(this.$el);
				this.visible = false;

				return;
			}

			this.stickersObserver?.observe(this.$el, this.setVisible);
		},
		setVisible(isVisible: boolean)
		{
			this.visible = isVisible;
		},
		// the tab draws nothing but its frame from now on
		onPlaybackFailed()
		{
			this.failed = true;
		},
	},
	template: `
		<button
			type="button"
			tabindex="-1"
			:title="packName"
			:aria-label="packName"
			:aria-current="isActive ? 'true' : null"
			:class="{'--active': this.isActive}"
			class="bx-im-stickers-header__item --focus-visible"
		>
			<BIcon
				v-if="isRecentPack"
				:name="OutlineIcons.CLOCK"
				:aria-hidden="true"
			/>
			<BIcon
				v-else-if="!packCover"
				:name="OutlineIcons.STICKER"
				:aria-hidden="true"
			/>
			<AnimatedSticker
				v-else-if="isPlaying"
				:uri="coverSticker.uri"
				:frameUri="packCover"
				:surface="PlaybackSurface.picker"
				@playbackFailed="onPlaybackFailed"
			/>
			<img v-else :src="packCover" alt="" loading="lazy" draggable="false" />
		</button>
	`,
};
