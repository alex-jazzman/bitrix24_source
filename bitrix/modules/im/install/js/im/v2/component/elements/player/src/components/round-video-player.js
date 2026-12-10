import 'main.polyfill.intersectionobserver';

import { type EventEmitter } from 'main.core.events';

import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type PlaybackTrack } from 'im.v2.lib.playback';
import { Outline as OutlineIcons, BIcon } from 'ui.icon-set.api.vue';

import { Utils } from 'im.v2.lib.utils';
import { AudioPlaybackRate, Color, FileStatus, PlaylistScope } from 'im.v2.const';
import { FadeAnimation } from 'im.v2.component.animation';

import { Playlist, type PlaylistTrack } from '../classes/playlist';
import { RoundVideoLegacyPlayback } from '../classes/round-video-legacy-playback';
import { ServicePlaybackView } from '../classes/service-playback-view';
import { PlaybackMode, PlaybackState, type PlaybackCommands } from '../const/round-video-player';
import { buildPlaybackTrack, type PlaybackView } from '../lib/playback-mapping';
import { RoundProgressBar } from './elements/round-progress-bar';
import { TranscriptionButton } from './elements/transcription-button/transcription-button';

import './css/round-video-player.css';

import type { JsonObject } from 'main.core';
import type { ImModelFile } from 'im.v2.model';

const MUTE_ICON_SIZE = 16;

// a video note draws no waveform, its track only needs a valid index
const VIDEO_NOTE_WAVEFORM_INDEX = 0;

// @vue/component
export const RoundVideoPlayer = {
	name: 'RoundVideoPlayer',
	components: { BIcon, FadeAnimation, RoundProgressBar, TranscriptionButton },
	props: {
		item: {
			type: Object,
			required: true,
		},
		message: {
			type: Object,
			required: true,
		},
		startWithSound: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['openTranscription'],
	data(): JsonObject
	{
		return {
			playbackMode: PlaybackMode.autoplay,
			playbackState: PlaybackState.loading,
			currentTime: 0,
			duration: 0,
			animationFrameId: null,
			currentTimeSmoothed: 0,
			currentRate: AudioPlaybackRate['1'],
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		MUTE_ICON_SIZE: () => MUTE_ICON_SIZE,
		Color: () => Color,
		file(): ImModelFile
		{
			return this.item;
		},
		// Watching a note is not what the download policy takes away, and a restricted one comes
		// without urlDownload, so the source of the playback is the address to show the file.
		videoSource(): string
		{
			return this.file.urlShow || this.file.urlDownload;
		},
		isAutoplay(): boolean
		{
			return this.playbackMode === PlaybackMode.autoplay;
		},
		isServicePlaybackEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isBackgroundAudioPlaybackAvailable);
		},
		dialogId(): string
		{
			return this.$store.getters['chats/getByChatId'](this.file.chatId)?.dialogId ?? '';
		},
		isServiceRecord(): boolean
		{
			return this.isServicePlaybackEnabled && this.getServiceView().isCurrent();
		},
		isServiceRecordPlaying(): boolean
		{
			return this.isServiceRecord && this.playback.isPlaying;
		},
		playback(): PlaybackView
		{
			return this.isServiceRecord ? this.getServiceView().getView(0) : this.ownPlayback;
		},
		// the element of the service shows the record in the circle, so the preview downloads nothing meanwhile
		previewSrc(): ?string
		{
			return this.isServiceRecord ? null : this.videoSource;
		},
		ownPlayback(): PlaybackView
		{
			return {
				isPlaying: this.playbackState === PlaybackState.playing,
				isLoading: this.playbackState === PlaybackState.loading,
				isLoaded: this.duration > 0,
				timeCurrent: this.currentTime,
				timeTotal: this.duration,
				rate: this.currentRate,
			};
		},
		playbackCommands(): PlaybackCommands
		{
			if (this.isServicePlaybackEnabled)
			{
				return {
					toggle: () => this.getServiceView().toggle(),
					startWithSound: () => this.getServiceView().ensurePlaying(),
					changeRate: () => this.getServiceView().changeRate(),
				};
			}

			return this.legacyPlayback.getCommands();
		},
		// The muted loop of the preview: before the circle starts with sound on its own element, or, with the
		// service, while the record of the circle is not the current one.
		isPreviewing(): boolean
		{
			return this.isAutoplay && !this.isServiceRecord;
		},
		isProgressAnimated(): boolean
		{
			if (this.isServicePlaybackEnabled)
			{
				return this.isServiceRecordPlaying;
			}

			return this.playbackState === PlaybackState.playing;
		},
		formattedTime(): string
		{
			const { isLoading, timeCurrent, timeTotal } = this.playback;
			if (!isLoading && !timeTotal)
			{
				return '--:--';
			}

			return Utils.date.formatMediaDurationTime(timeTotal - timeCurrent);
		},
		videoElement(): HTMLVideoElement
		{
			return this.$refs.videoElement;
		},
		currentProgress(): number
		{
			const { timeTotal } = this.playback;
			if (timeTotal === 0)
			{
				return 0;
			}

			return (this.currentTimeSmoothed / timeTotal) * 100;
		},
		isPaused(): boolean
		{
			return !this.playback.isPlaying && !this.playback.isLoading;
		},
		isTranscriptionAvailable(): boolean
		{
			return this.file.isTranscribable
				&& FeatureManager.isFeatureAvailable(Feature.videoNoteTranscriptionAvailable)
				&& FeatureManager.isFeatureAvailable(Feature.copilotAvailable);
		},
		isPlaybackRateFeatureAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isVideoNotePlaybackRateAvailable);
		},
		isPlaybackRateAvailable(): boolean
		{
			// the service plays every record at the common rate, so the option of the circle does not apply to it
			const hasRateControl = this.isServicePlaybackEnabled || this.isPlaybackRateFeatureAvailable;

			return this.file.status === FileStatus.done && hasRateControl;
		},
		currentRateLabel(): string
		{
			return `${this.playback.rate}x`;
		},
		rateControlAriaLabel(): string
		{
			return this.loc('IM_ELEMENTS_PLAYER_ROUND_VIDEO_RATE_ARIA', { '#RATE#': this.currentRateLabel });
		},
	},
	watch: {
		isProgressAnimated(isAnimated: boolean)
		{
			if (isAnimated)
			{
				this.startProgressAnimation();

				return;
			}

			this.stopProgressAnimation();
		},
		// the mute indicator takes the place of the rate control, so the focus it holds moves to the circle
		// before the render removes the control
		isPreviewing: {
			handler(isPreviewing: boolean)
			{
				if (!isPreviewing || document.activeElement !== this.$refs.rateControl)
				{
					return;
				}

				// moving the focus must not pull the feed back to a circle the user has already scrolled away from
				this.$refs.body.focus({ preventScroll: true });
			},
			flush: 'pre',
		},
		isServiceRecord: {
			handler(isServiceRecord: boolean)
			{
				if (!isServiceRecord)
				{
					return;
				}

				this.videoElement.pause();
				// Vue has already removed the source, but that alone keeps the current download going
				this.videoElement.load();
			},
			flush: 'post',
		},
	},
	created()
	{
		// until the observer reports, the preview counts as visible, so it loops from the first load
		this.isPreviewInView = true;
		if (!this.isServicePlaybackEnabled)
		{
			this.legacyPlayback = new RoundVideoLegacyPlayback(this);
		}

		Playlist.getInstance(PlaylistScope.chat).register(this.playlistTrack());
	},
	mounted()
	{
		this.getObserver().observe(this.$refs.body);

		if (this.isServicePlaybackEnabled)
		{
			this.getServiceView().registerPlace();
		}

		this.subscribeToEvents();

		// a circle rendered while its record already sounds, as on the way back from the transcription
		if (this.isProgressAnimated)
		{
			this.startProgressAnimation();
		}

		if (this.startWithSound)
		{
			this.playbackCommands.startWithSound();
		}
	},
	beforeUnmount()
	{
		// the service takes its element away while the place is still in the document, so the sound goes on
		if (this.isServicePlaybackEnabled)
		{
			this.getServiceView().unregisterPlace();
		}
		this.stopProgressAnimation();
		this.getObserver().unobserve(this.$refs.body);
		Playlist.getInstance(PlaylistScope.chat).unregister(this.playlistTrack());
		this.unsubscribeFromEvents();
	},
	methods: {
		subscribeToEvents()
		{
			if (this.isServicePlaybackEnabled)
			{
				this.getServiceView().attach();

				return;
			}

			this.legacyPlayback.attach();
		},
		unsubscribeFromEvents()
		{
			if (this.isServicePlaybackEnabled)
			{
				this.getServiceView().detach();

				return;
			}

			this.legacyPlayback.detach();
		},
		// the watchers read isServiceRecord before created, so the view is made on first use, like the observer
		getServiceView(): ServicePlaybackView
		{
			if (this.serviceView)
			{
				return this.serviceView;
			}

			this.serviceView = new ServicePlaybackView({
				getAddress: () => ({ messageId: this.message.id, fileId: this.file.id }),
				getScope: () => PlaylistScope.chat,
				emitter: this.getEmitter(),
				buildTrack: () => this.getPlaybackTrack(),
				scrollIntoView: () => this.scrollIntoView(),
				getPlace: () => this.$refs.place,
			});

			return this.serviceView;
		},
		getPlaybackTrack(): PlaybackTrack
		{
			return buildPlaybackTrack({
				file: this.file,
				src: this.videoSource,
				messageId: this.message.id,
				scope: PlaylistScope.chat,
				dialogId: this.dialogId,
				authorId: this.message.authorId,
				waveformIndex: VIDEO_NOTE_WAVEFORM_INDEX,
			});
		},
		playVideo()
		{
			if (this.isServicePlaybackEnabled)
			{
				// The sound belongs to the service: the element of the circle only loops the muted preview. The
				// preview that gets its source back off the screen waits for the observer to bring it into view.
				if (this.isPreviewInView)
				{
					void this.videoElement.play();
				}

				return;
			}

			this.legacyPlayback.playOwnVideo();
		},
		pauseVideo()
		{
			this.videoElement.pause();
		},
		handleLoadedMetaData()
		{
			this.duration = this.videoElement.duration;
			this.playVideo();
		},
		handleCanPlayThrough()
		{
			if (this.playbackState === PlaybackState.loading)
			{
				this.playVideo();
			}
		},
		handlePlay()
		{
			this.playbackState = PlaybackState.playing;
		},
		handlePause()
		{
			this.playbackState = PlaybackState.paused;
		},
		handleEnded()
		{
			// with the service the element of the circle only loops the muted preview, which never ends
			if (this.isServicePlaybackEnabled)
			{
				return;
			}

			this.legacyPlayback.handleEnded();
		},
		scrollIntoView()
		{
			this.$refs.body.scrollIntoView({ behavior: 'smooth', block: 'center' });
		},
		handleTimeUpdate()
		{
			this.currentTime = this.videoElement.currentTime;
		},
		handleError(event: Event)
		{
			// the preview released for the record of the service fails and aborts on purpose
			if (this.isServiceRecord)
			{
				return;
			}

			console.error('Im.RoundVideoPlayer: loading failed', event);
			this.playbackState = PlaybackState.loading;
			this.duration = 0;
		},
		// See AudioPlayer.playlistTrack: the message is a part of the address of a track.
		playlistTrack(): PlaylistTrack
		{
			return { messageId: this.message.id, file: this.file };
		},
		getObserver(): IntersectionObserver
		{
			if (this.observer)
			{
				return this.observer;
			}

			this.observer = new IntersectionObserver((entries) => {
				entries.forEach((entry) => {
					this.isPreviewInView = entry.isIntersecting;
					if (!this.isPreviewing)
					{
						return;
					}

					if (entry.isIntersecting)
					{
						this.playVideo();
					}
					else
					{
						this.pauseVideo();
					}
				});
			}, { threshold: [0, 1] });

			return this.observer;
		},
		startProgressAnimation()
		{
			const update = () => {
				if (!this.videoElement)
				{
					return;
				}
				this.currentTimeSmoothed = this.getPlaybackTime();
				this.animationFrameId = requestAnimationFrame(update);
			};
			update();
		},
		stopProgressAnimation()
		{
			if (!this.animationFrameId)
			{
				return;
			}

			cancelAnimationFrame(this.animationFrameId);
			this.animationFrameId = null;
		},
		getPlaybackTime(): number
		{
			return this.isServiceRecord ? this.getServiceView().getCurrentTime() : this.videoElement.currentTime;
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(code: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(code, replacements);
		},
	},
	template: `
		<div class="bx-im-round-video-player__container" data-testid="im-round-video-player">
			<FadeAnimation :duration="200">
				<div
					v-if="isPreviewing"
					class="bx-im-round-video-player__mute"
					data-testid="im-round-video-player-mute"
				>
					<BIcon
						:name="OutlineIcons.SOUND_OFF"
						:color="Color.white"
						:size="MUTE_ICON_SIZE"
					/>
				</div>
				<button
					v-else-if="isPlaybackRateAvailable"
					type="button"
					class="bx-im-round-video-player__rate-button --focus-visible"
					data-testid="im-round-video-player-rate-btn"
					:aria-label="rateControlAriaLabel"
					ref="rateControl"
					@click="playbackCommands.changeRate()"
				>{{ currentRateLabel }}</button>
			</FadeAnimation>
			<div v-if="isTranscriptionAvailable" class="bx-im-round-video-player__transcribe-button">
				<TranscriptionButton
					:file="file"
					:messageId="message.id"
					:isOpened="false"
					:isOverlay="true"
					@transcriptionToggle="$emit('openTranscription')"
				/>
			</div>
			<div class="bx-im-round-video-player__time-container">
				<div
					class="bx-im-round-video-player__time"
					data-testid="im-round-video-player-time"
				>{{ formattedTime }}</div>
			</div>
			<div
				class="bx-im-round-video-player__video-container"
				data-testid="im-round-video-player-video-container"
				ref="body"
				tabindex="-1"
				@click.stop="playbackCommands.toggle()"
			>
				<video
					:src="previewSrc"
					class="bx-im-round-video-player__video"
					:poster="file.urlPreview"
					ref="videoElement"
					data-testid="im-round-video-player-video"
					preload="metadata"
					playsinline
					loop
					muted
					@abort="handleError"
					@error="handleError"
					@canplaythrough="handleCanPlayThrough"
					@loadedmetadata="handleLoadedMetaData"
					@timeupdate="handleTimeUpdate"
					@play="handlePlay"
					@pause="handlePause"
					@ended="handleEnded"
				></video>
				<div
					ref="place"
					class="bx-im-round-video-player__place"
					data-testid="im-round-video-player-place"
				></div>
				<FadeAnimation :duration="200">
					<div v-if="isPaused" class="bx-im-round-video-player__start-play_button"></div>
				</FadeAnimation>
				<FadeAnimation :duration="200">
					<RoundProgressBar
						v-if="!isPreviewing"
						:progress="currentProgress"
					/>
				</FadeAnimation>
			</div>
		</div>
	`,
};
