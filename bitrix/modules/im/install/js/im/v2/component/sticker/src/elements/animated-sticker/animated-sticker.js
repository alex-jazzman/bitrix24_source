import { PlaybackSurface } from 'im.v2.const';

import { playbackScheduler, type PlaybackListener } from '../../classes/playback-scheduler';
import { releaseVideoElement } from '../../functions/video';

import './animated-sticker.css';

/**
 * Animated sticker. Plays the WEBM in a loop for as long as it stays mounted and holds a player of
 * the page, and falls back to the static frame for as long as it draws a file whose playback was
 * refused - the refusal itself is the only signal we have, since querying codec support says
 * nothing about transparency support. A player is asked for from the scheduler of the page in the
 * name of the surface the caller puts the sticker on: past the budget of the page the sticker draws
 * its frame and waits for a player to come back, and it never takes one from a surface standing
 * above its own. The size comes from the caller: the element stretches to the container it is
 * placed in.
 */
// @vue/component
export const AnimatedSticker = {
	name: 'AnimatedSticker',
	props: {
		uri: {
			type: String,
			required: true,
		},
		frameUri: {
			type: String,
			default: '',
		},
		// where the sticker is drawn: the surfaces of the page compete for its players by this
		surface: {
			type: Number,
			default: PlaybackSurface.feed,
		},
	},
	emits: ['playbackFailed'],
	data(): Object
	{
		return {
			playbackFailed: false,
			// a whole batch of stickers asks the scheduler before anything is redrawn, so the ones
			// past the budget never draw a video and never create a decoder to give back
			hasPlayer: false,
		};
	},
	computed: {
		showsFrame(): boolean
		{
			return this.playbackFailed || !this.hasPlayer;
		},
	},
	watch: {
		// a surface may put another file in the place of the one being played - the tab strip changes
		// the cover of a pack, the enlarged view follows the cursor across the grid. The element is the
		// same one, and a source given to a video resets its playback, so the new file is started anew;
		// a refusal belongs to the file that was refused, so it is not carried over to this one.
		uri()
		{
			this.playbackFailed = false;
			this.startPlayback();
		},
	},
	created()
	{
		// the listener is the identity of the sticker at the scheduler; it must not be reactive
		this.playbackListener = ({
			onPlaybackGranted: () => this.onPlaybackGranted(),
			onPlaybackRevoked: () => this.onPlaybackRevoked(),
		}: PlaybackListener);
	},
	// a player refused here is not a refusal of the sticker: it keeps its frame until the scheduler
	// comes back to it with a player let go of by a surface above
	mounted()
	{
		this.startPlayback();
	},
	beforeUnmount()
	{
		playbackScheduler.release(this.playbackListener);
		this.releasePlayer();
	},
	methods: {
		// the player is asked for rather than taken as held: a sticker that gave one up over a refusal
		// holds none, and asking again takes no second one - the scheduler knows the sticker by its
		// listener and gives back the very player it already has
		startPlayback()
		{
			if (playbackScheduler.acquire(this.playbackListener, this.surface))
			{
				this.onPlaybackGranted();

				return;
			}

			this.hasPlayer = false;
		},
		play()
		{
			this.$refs.video?.play()?.catch((error: Error) => this.onPlayRejected(error));
		},
		// there is no element to release once the frame replaced it
		releasePlayer()
		{
			if (this.$refs.video)
			{
				releaseVideoElement(this.$refs.video);
			}
		},
		onPlaybackGranted()
		{
			this.hasPlayer = true;
			this.$nextTick(() => this.play());
		},
		// the player is let go of while its element is still in the markup: a decoder is returned by its source
		onPlaybackRevoked()
		{
			this.releasePlayer();
			this.hasPlayer = false;
		},
		onPlayRejected(error: Error)
		{
			// pausing or unmounting a video with a pending play request aborts it - this is not a refusal
			if (error.name === 'AbortError')
			{
				return;
			}

			this.onPlaybackFailed();
		},
		// a sticker refused a player never asks for one again for this file: the decoder is given back
		// here, while its element is still in the markup, and the player goes back to the page at once
		onPlaybackFailed()
		{
			if (this.playbackFailed)
			{
				return;
			}

			this.playbackFailed = true;
			this.releasePlayer();
			playbackScheduler.release(this.playbackListener);
			this.$emit('playbackFailed');
		},
	},
	template: `
		<img
			v-if="showsFrame"
			:src="frameUri"
			class="bx-im-animated-sticker"
			alt=""
			draggable="false"
		/>
		<video
			v-else
			ref="video"
			:src="uri"
			:poster="frameUri"
			class="bx-im-animated-sticker"
			data-testid="im-animated-sticker-video"
			preload="metadata"
			playsinline
			loop
			muted
			@error="onPlaybackFailed"
		></video>
	`,
};
