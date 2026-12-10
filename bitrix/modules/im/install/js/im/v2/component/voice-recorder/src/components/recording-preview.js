import { Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { TextXs } from 'ui.system.typography.vue';

import { Timeline } from 'im.v2.component.elements.player';
import { Logger } from 'im.v2.lib.logger';

import { formatDurationText } from '../helpers/duration';

import './css/recording-panel.css';

// a step of the arrows along a record of the length a voice message usually has
const SEEK_STEP_SECONDS = 5;

// @vue/component
export const RecordingPreview = {
	name: 'VoiceRecordingPreview',
	components: { Chip, TextXs, Timeline },
	props:
	{
		blob: {
			type: Blob,
			required: true,
		},
		durationSeconds: {
			type: Number,
			required: true,
		},
	},
	data(): Object
	{
		return {
			sourceUrl: '',
			isPlaying: false,
			isLoaded: false,
			hasPlaybackError: false,
			timeCurrent: 0,
			sourceDurationSeconds: 0,
		};
	},
	computed:
	{
		ChipDesign: () => ChipDesign,
		ChipSize: () => ChipSize,
		// the fragment a browser hands over is often a little shorter than what the session counted, and
		// the track is drawn by the length the element really has whenever it knows it. The duration
		// that travels with the record stays the counted one — it is what the chat is told
		trackTotalSeconds(): number
		{
			return this.sourceDurationSeconds > 0 ? this.sourceDurationSeconds : this.durationSeconds;
		},
		playbackIcon(): string
		{
			return this.isPlaying ? OutlineIcons.PAUSE_M : OutlineIcons.PLAY_M;
		},
		playbackHint(): string
		{
			return this.isPlaying
				? this.loc('IM_TEXTAREA_VOICE_RECORDER_PLAYBACK_PAUSE')
				: this.loc('IM_TEXTAREA_VOICE_RECORDER_PLAYBACK_PLAY');
		},
		// while the record plays the meta counts down what is left of the track it is drawn by, and at
		// rest it names the length the chat will be told: a remainder taken of another length goes
		// negative at the end of the playback
		metaInfo(): string
		{
			const time = this.isPlaying ? this.trackTotalSeconds - this.timeCurrent : this.durationSeconds;

			return formatDurationText(time);
		},
		playbackErrorText(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_PLAYBACK_ERROR');
		},
		seekHint(): string
		{
			return this.loc('IM_TEXTAREA_VOICE_RECORDER_PLAYBACK_SEEK');
		},
		// the place in the record is announced as a length, not as the bare seconds the slider carries
		seekValueText(): string
		{
			return formatDurationText(this.timeCurrent);
		},
		seekPosition(): number
		{
			return Math.round(this.timeCurrent);
		},
		seekTotal(): number
		{
			return Math.round(this.trackTotalSeconds);
		},
	},
	created()
	{
		// the record is not a message yet: it is heard from the local file and never enters the
		// playback queue of the chat
		this.sourceUrl = URL.createObjectURL(this.blob);
	},
	// the record is read from a blob that is already in the page, so its length is often known before
	// this component exists at all and the event announcing it never reaches the handler below
	mounted()
	{
		this.isLoaded = this.source().readyState >= HTMLMediaElement.HAVE_METADATA;
		this.readSourceDuration();
	},
	beforeUnmount()
	{
		URL.revokeObjectURL(this.sourceUrl);
	},
	methods:
	{
		async togglePlayback(): Promise<void>
		{
			if (this.isPlaying)
			{
				this.source().pause();

				return;
			}

			try
			{
				await this.source().play();
			}
			catch (error)
			{
				Logger.error('VoiceRecordingPreview: playback of the record failed', error);
				this.onPlaybackError();
			}
		},
		onPlaybackError()
		{
			this.hasPlaybackError = true;
		},
		onTimeUpdate()
		{
			// the recorder writes no duration into its fragment: where the element does not know the
			// length of the record the counted one stands in, and the position can run past it
			this.timeCurrent = Math.min(this.source().currentTime, this.trackTotalSeconds);
		},
		// the track answers with a share of its length, and the position is taken of the length the
		// track was drawn by: the two must be the same number or the playback lands beside the click
		seekTo(progress: number)
		{
			this.moveTo(this.trackTotalSeconds * (progress / 100));
		},
		// the arrows step along the record and the edge keys take the playback to its ends: the pointer
		// is not the only way to reach a place in a record
		handleSeekKeydown(event: KeyboardEvent)
		{
			const positions = {
				ArrowRight: this.timeCurrent + SEEK_STEP_SECONDS,
				ArrowUp: this.timeCurrent + SEEK_STEP_SECONDS,
				ArrowLeft: this.timeCurrent - SEEK_STEP_SECONDS,
				ArrowDown: this.timeCurrent - SEEK_STEP_SECONDS,
				Home: 0,
				End: this.trackTotalSeconds,
			};

			if (!(event.key in positions))
			{
				return;
			}

			event.preventDefault();
			this.moveTo(positions[event.key]);
		},
		// a record whose length the element has not read yet has no place to be moved to
		moveTo(seconds: number)
		{
			if (!this.isLoaded)
			{
				return;
			}

			const position = Math.min(Math.max(seconds, 0), this.trackTotalSeconds);

			this.source().currentTime = position;
			this.timeCurrent = position;
		},
		onMetadata()
		{
			this.isLoaded = true;
			this.readSourceDuration();
		},
		readSourceDuration()
		{
			const duration = this.source().duration;

			this.sourceDurationSeconds = Number.isFinite(duration) && duration > 0 ? duration : 0;
		},
		onEnded()
		{
			this.source().currentTime = 0;
			this.timeCurrent = 0;
		},
		source(): HTMLAudioElement
		{
			return this.$refs.source;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-voice-recording-panel__row" data-testid="im-textarea-recording-preview">
			<div class="bx-im-voice-recording-panel__lead">
				<!-- the playback is not the main action of the panel: the send is. The chip carries the
					 accessible name and the role by hand because the chip of the design system is a div
					 that answers Enter alone -->
				<Chip
					:design="ChipDesign.OutlineAccent2"
					:size="ChipSize.Md"
					:icon="playbackIcon"
					:text="playbackHint"
					:aria-label="playbackHint"
					:title="playbackHint"
					role="button"
					rounded
					collapsed
					data-testid="im-textarea-recording-playback"
					@click="togglePlayback"
					@keydown.space.prevent="togglePlayback"
				/>
			</div>
			<!-- the rest of the wave is the whole length of the record, and the played part fills it.
				 The track carries its role by hand because the timeline of the player is a box that
				 answers a click alone: without it a record could only be moved through with a pointer -->
			<div
				:aria-label="seekHint"
				:aria-valuemax="seekTotal"
				:aria-valuenow="seekPosition"
				:aria-valuetext="seekValueText"
				class="bx-im-voice-recording-panel__wave --seekable"
				role="slider"
				tabindex="0"
				aria-valuemin="0"
				data-testid="im-textarea-recording-track"
				@keydown="handleSeekKeydown"
			>
				<Timeline
					:loaded="isLoaded"
					:timeCurrent="timeCurrent"
					:timeTotal="trackTotalSeconds"
					stretched
					@change="seekTo"
				/>
			</div>
			<!-- a record the browser cannot read is still sent from here, so the meta names the failure
				 instead of leaving a playback control that does nothing -->
			<TextXs
				v-if="hasPlaybackError"
				class="bx-im-voice-recording-panel__meta --error"
				data-testid="im-textarea-recording-playback-error"
			>{{ playbackErrorText }}</TextXs>
			<TextXs
				v-else
				class="bx-im-voice-recording-panel__meta"
				data-testid="im-textarea-recording-meta"
			>{{ metaInfo }}</TextXs>
			<audio
				:src="sourceUrl"
				ref="source"
				class="bx-im-voice-recording-panel__source"
				preload="metadata"
				data-testid="im-textarea-recording-source"
				@error="onPlaybackError"
				@loadedmetadata="onMetadata"
				@durationchange="readSourceDuration"
				@timeupdate="onTimeUpdate"
				@play="isPlaying = true"
				@pause="isPlaying = false"
				@ended="onEnded"
			></audio>
		</div>
	`,
};
