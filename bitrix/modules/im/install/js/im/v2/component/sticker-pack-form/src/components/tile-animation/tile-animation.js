import { PlaybackSurface, StickerType } from 'im.v2.const';
import { AnimatedSticker } from 'im.v2.component.sticker';

import { getKnownFileStickerFormat } from '../../classes/sticker-format';

import './tile-animation.css';

const TILE_SELECTOR = '.ui-tile-uploader-item';
// the frame of the tile is the box the animation covers, and the only positioned box of its size
const FRAME_SELECTOR = '.ui-tile-uploader-item-image';

/**
 * Plays an animated sticker on the tile of the form, so the file is seen the way it will look in
 * the pack. The tile itself belongs to the widget of ui: the only place a component of ours can be
 * given a tile to work with is the extra action, which lives in a corner of it, so the playing
 * layer is teleported from there onto the frame of the tile and the frame stays underneath.
 *
 * The extra action appears once the file is uploaded, and so does the animation - at the same
 * moment the widget lifts the dimming of an unfinished upload, in one visible change of the tile.
 */
// @vue/component
export const TileAnimation = {
	name: 'TileAnimation',
	components: { AnimatedSticker },
	inject: ['uploader', 'stickersObserver'],
	props: {
		/** @type TileWidgetItem */
		item: {
			type: Object,
			required: true,
		},
	},
	data(): Object
	{
		return {
			frameNode: null,
			sourceUri: '',
			visible: false,
			failed: false,
		};
	},
	computed: {
		PlaybackSurface: () => PlaybackSurface,
		// the kind is asked of the file rather than of the tile: the file carries what it was taken as
		isAnimated(): boolean
		{
			return getKnownFileStickerFormat(this.uploader.getFile(this.item.id)) === StickerType.webm;
		},
		isPlaying(): boolean
		{
			return this.frameNode !== null && this.visible && !this.failed;
		},
	},
	created()
	{
		this.tile = null;
	},
	mounted()
	{
		if (!this.isAnimated)
		{
			return;
		}

		const tile: ?HTMLElement = this.$el.closest(TILE_SELECTOR);
		const frameNode: ?HTMLElement = tile?.querySelector(FRAME_SELECTOR);
		// the file is gone by now if the tile was removed while the frame was being prepared
		const binary: ?Blob = this.uploader.getFile(this.item.id)?.getBinary();
		if (!frameNode || !binary)
		{
			return;
		}

		this.tile = tile;
		this.frameNode = frameNode;
		this.sourceUri = URL.createObjectURL(binary);
		this.stickersObserver.observe(tile, this.setVisible);
	},
	beforeUnmount()
	{
		if (this.tile)
		{
			this.stickersObserver.unobserve(this.tile);
			this.tile = null;
		}

		if (this.sourceUri !== '')
		{
			URL.revokeObjectURL(this.sourceUri);
			this.sourceUri = '';
		}
	},
	methods: {
		setVisible(isVisible: boolean)
		{
			this.visible = isVisible;
		},
		// the tile keeps its frame on its own, so a file the browser refuses just stays a picture
		onPlaybackFailed()
		{
			this.failed = true;
		},
	},
	template: `
		<span class="bx-im-sticker-pack-form-tile-animation">
			<Teleport v-if="isPlaying" :to="frameNode">
				<span
					class="bx-im-sticker-pack-form-tile-animation__layer"
					data-testid="im-sticker-pack-form-tile-animation-layer"
				>
					<AnimatedSticker
						:uri="sourceUri"
						:frameUri="item.previewUrl"
						:surface="PlaybackSurface.form"
						@playbackFailed="onPlaybackFailed"
					/>
				</span>
			</Teleport>
		</span>
	`,
};
