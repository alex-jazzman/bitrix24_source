import { defineComponent, PropType } from 'ui.vue3';
import { Outline } from 'ui.icon-set.api.core';
import { AirButtonStyle, Button, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';
import { FocusNavigator } from 'ui.a11y';
import { AudioPlayerComponent } from 'crm.audio-player';

import { type CallRecordData } from '../../types';

export type PlaybackRequest = CallRecordData & {
	requestId: number;
	seconds: number;
};

export const AiDrawerPlayer = defineComponent({
	name: 'AiDrawerPlayer',

	components: {
		AudioPlayerComponent,
		PlayerButton: Button,
	},

	props: {
		playbackRequest: {
			type: Object as PropType<PlaybackRequest>,
			default: null,
		},
		recordData: {
			type: Object as PropType<CallRecordData>,
			required: true,
		},
	},

	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonIcon,
			ButtonSize,
		};
	},

	data(): any
	{
		return {
			isPlayerVisible: false,
			isPlaying: false,
			playerButtonText: '00:00 / --:--',
			playbackOperationId: 0,
			isPlaybackPending: false,
			isUnmounted: false,
		};
	},

	computed: {
		recordKey(): string
		{
			return JSON.stringify([this.recordData.recordId, this.recordData.recordSrc]);
		},
		playerIcon(): string
		{
			return this.isPlaying ? Outline.PAUSE_L : Outline.PLAY_L;
		},
	},

	watch: {
		recordKey: {
			flush: 'sync',
			handler(): void
			{
				this.hidePlayer();
				this.isPlaying = false;
				this.playerButtonText = '00:00 / --:--';
			},
		},
		playbackRequest: {
			flush: 'sync',
			immediate: true,
			handler(request: PlaybackRequest | null): void
			{
				if (!request)
				{
					this.pause();

					return;
				}

				void this.playSelectedRange(request);
			},
		},
	},

	mounted(): void
	{
		void this.$nextTick(() => {
			if (this.isUnmounted)
			{
				return;
			}

			const audioPlayer = this.getAudioPlayer();
			audioPlayer?.loadFile?.(false);
			this.syncTimes();

			this.$watch(
				() => {
					const recordKey = this.recordKey;
					const player = this.getAudioPlayer();
					if (!player)
					{
						return '';
					}

					return `${recordKey}:${player.state}:${player.timeCurrent}:${player.timeTotal}`;
				},
				() => this.syncTimes(),
				{ flush: 'post' },
			);
		});
	},

	beforeUnmount(): void
	{
		this.isUnmounted = true;
		this.pause();
	},

	methods: {
		handleClose(): void
		{
			FocusNavigator.focusFirst(this.$refs.playerButtonContainer as HTMLElement, { preventScroll: true });
			this.hidePlayer();
		},

		async playSelectedRange(request: PlaybackRequest): Promise<void>
		{
			if (!this.matchesRecord(request))
			{
				return;
			}

			this.pause();
			const operationId = this.playbackOperationId;
			this.isPlaybackPending = true;
			this.isPlayerVisible = true;
			await this.$nextTick();
			if (!this.isCurrentPlaybackOperation(operationId) || !this.matchesRecord(request))
			{
				return;
			}

			try
			{
				await this.getAudioPlayer()?.playFrom(request.seconds);
			}
			finally
			{
				if (this.isCurrentPlaybackOperation(operationId))
				{
					this.isPlaybackPending = false;
					this.syncTimes();
				}
			}
		},

		matchesRecord(request: PlaybackRequest): boolean
		{
			return request.recordId === this.recordData.recordId && request.recordSrc === this.recordData.recordSrc;
		},

		isCurrentPlaybackOperation(operationId: number): boolean
		{
			return !this.isUnmounted && this.isPlayerVisible && operationId === this.playbackOperationId;
		},

		togglePlayback(): void
		{
			if (this.isPlaybackPending)
			{
				this.pause();

				return;
			}

			this.isPlayerVisible = true;
			this.playbackOperationId += 1;
			const operationId = this.playbackOperationId;
			void this.$nextTick(() => {
				if (!this.isCurrentPlaybackOperation(operationId))
				{
					return;
				}

				const player = this.getAudioPlayer();
				if (!player)
				{
					return;
				}

				if (String(player.state) === 'play')
				{
					this.pause();
				}
				else
				{
					player.play();
				}
			});
		},

		pause(): void
		{
			this.playbackOperationId += 1;
			this.isPlaybackPending = false;
			this.getAudioPlayer()?.pause();
		},

		hidePlayer(): void
		{
			this.isPlayerVisible = false;
			this.pause();
		},

		getAudioPlayer(): any
		{
			return this.$refs.audioPlayer as any;
		},

		syncTimes(): void
		{
			const audioPlayer = this.getAudioPlayer();
			if (!audioPlayer)
			{
				return;
			}

			const timeCurrent = Number(audioPlayer.timeCurrent) || 0;
			const timeTotal = Number(audioPlayer.timeTotal) || 0;

			this.playerButtonText = `${this.formatTime(timeCurrent)} / ${this.formatTotalTime(timeTotal)}`;
			this.isPlaying = String(audioPlayer.state) === 'play';
		},

		formatTotalTime(seconds: number): string
		{
			if (!seconds)
			{
				return '--:--';
			}

			return this.formatTime(seconds);
		},

		formatTime(seconds: number): string
		{
			let remainingSeconds = Math.floor(seconds);

			const hour = Math.floor(remainingSeconds / 60 / 60);
			if (hour > 0)
			{
				remainingSeconds -= hour * 60 * 60;
			}

			const minute = Math.floor(remainingSeconds / 60);
			if (minute > 0)
			{
				remainingSeconds -= minute * 60;
			}

			return (hour > 0 ? `${hour}:` : '')
					+ (hour > 0 ? `${minute.toString().padStart(2, '0')}:` : `${minute}:`)
					+ remainingSeconds.toString().padStart(2, '0')
			;
		},
	},

	template: `
		<div
			ref="playerButtonContainer"
			class="crm-ai-report-drawer__toolbar-player-button"
			data-testid="crm-ai-report-drawer-player-toggle"
		>
			<PlayerButton
				:text="playerButtonText"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.SMALL"
				:leftIcon="playerIcon"
				class="ui-btn-round"
				@click="togglePlayback"
			/>
		</div>
		<div
			class="crm-ai-report-drawer__bottom-player"
			data-testid="crm-ai-report-drawer-bottom-player"
			v-show="isPlayerVisible"
		>
			<AudioPlayerComponent
				:key="recordKey"
				:id="recordData.recordId"
				:src="recordData.recordSrc"
				showCloseButton
				ref="audioPlayer"
				@close="handleClose"
			/>
		</div>
	`,
});
