import { type EventEmitter } from 'main.core.events';
import { FocusMonitor, FocusNavigator } from 'ui.a11y';
import { Animated, BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.animated';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import { TextSm, TextXs } from 'ui.system.typography.vue';

import { EventType, PlaybackTrackState } from 'im.v2.const';
import 'im.v2.css.classes';
import {
	PlaybackPauseReason,
	PlaybackQueue,
	PlaybackQueuePhase,
	PlaybackQueueStopReason,
	PlaybackRate,
	PlaybackService,
	type PlaybackQueueState,
	type PlaybackSnapshot,
	type PlaybackState,
} from 'im.v2.lib.playback';
import { Utils } from 'im.v2.lib.utils';

import { TrackState } from './components/track-state';

import './css/player-bar.css';

const PlayableStates = new Set([PlaybackTrackState.playing, PlaybackTrackState.paused]);

const LostSourceStates = new Set([
	PlaybackTrackState.accessDenied,
	PlaybackTrackState.messageDeleted,
	PlaybackTrackState.fileDeleted,
]);

const SeekStepSeconds = 5;
const SeekBackwardKeys = new Set(['ArrowLeft', 'ArrowDown']);
const SeekForwardKeys = new Set(['ArrowRight', 'ArrowUp']);
const PageKeys = new Set(['PageUp', 'PageDown']);

const isNamedControl = (element: HTMLElement): boolean => {
	return element.hasAttribute('aria-label') || element.textContent.trim() !== '';
};

// @vue/component
export const PlayerBar = {
	name: 'PlayerBar',
	components: { BIcon, TextSm, TextXs, TrackState },
	setup(): Object
	{
		return {
			Animated,
			Outline,
			Solid,
			sourceActionId: `bx-im-player-bar-source-action-${Utils.text.getUuidV4()}`,
		};
	},
	data(): Object
	{
		return { announcedPosition: 0, dragPosition: null };
	},
	computed:
	{
		playbackService(): PlaybackService
		{
			return PlaybackService.getInstance();
		},
		snapshot(): ?PlaybackSnapshot
		{
			return this.playbackService.getSnapshot();
		},
		playbackState(): PlaybackState
		{
			return this.playbackService.getState();
		},
		queueState(): PlaybackQueueState
		{
			return PlaybackQueue.getInstance().getState();
		},
		// the ended record is paused for the service, while the queue is still fetching the next one
		shownTrackState(): string
		{
			if (this.queueState.phase === PlaybackQueuePhase.awaitingPortion)
			{
				return PlaybackTrackState.loading;
			}

			return this.playbackState.trackState;
		},
		isQueueEnded(): boolean
		{
			return this.queueState.phase === PlaybackQueuePhase.stopped
				&& this.queueState.stopReason === PlaybackQueueStopReason.endOfHistory
			;
		},
		isPlaying(): boolean
		{
			return this.shownTrackState === PlaybackTrackState.playing;
		},
		isPlayable(): boolean
		{
			return PlayableStates.has(this.shownTrackState);
		},
		isLoading(): boolean
		{
			return this.shownTrackState === PlaybackTrackState.loading;
		},
		isWaitingForSource(): boolean
		{
			return this.isLoading || this.shownTrackState === PlaybackTrackState.fileProcessing;
		},
		isSourceReachable(): boolean
		{
			return !LostSourceStates.has(this.shownTrackState);
		},
		isSeekable(): boolean
		{
			return this.isPlayable && this.duration > 0;
		},
		duration(): number
		{
			return this.snapshot?.duration ?? 0;
		},
		position(): number
		{
			return this.playbackState.position;
		},
		shownPosition(): number
		{
			return this.dragPosition ?? this.position;
		},
		rate(): number
		{
			return this.playbackState.rate;
		},
		chatTitle(): string
		{
			return this.$store.getters['chats/get'](this.snapshot?.dialogId)?.name ?? '';
		},
		trackTypeText(): string
		{
			if (this.snapshot?.isVideoNote)
			{
				return this.loc('IM_PLAYER_BAR_TRACK_TYPE_VIDEO_NOTE');
			}

			return this.snapshot?.isVoiceNote
				? this.loc('IM_PLAYER_BAR_TRACK_TYPE_VOICE_NOTE')
				: this.loc('IM_PLAYER_BAR_TRACK_TYPE_AUDIO_FILE');
		},
		sourceName(): string
		{
			const replacements = {
				'#TYPE#': this.trackTypeText,
				'#AUTHOR#': this.snapshot.authorName,
			};

			if (this.chatTitle === '')
			{
				return this.loc('IM_PLAYER_BAR_SOURCE_NAME_WITHOUT_CHAT', replacements);
			}

			return this.loc('IM_PLAYER_BAR_SOURCE_NAME', { ...replacements, '#CHAT#': this.chatTitle });
		},
		positionText(): string
		{
			return Utils.date.formatMediaDurationTime(this.shownPosition);
		},
		durationText(): string
		{
			return Utils.date.formatMediaDurationTime(this.duration);
		},
		playbackActionText(): string
		{
			return this.isPlaying
				? this.loc('IM_PLAYER_BAR_ACTION_PAUSE')
				: this.loc('IM_PLAYER_BAR_ACTION_PLAY');
		},
		rateText(): string
		{
			return `${this.rate}x`;
		},
		rateActionText(): string
		{
			return this.loc('IM_PLAYER_BAR_ACTION_RATE', { '#RATE#': this.rateText });
		},
		progressPosition(): number
		{
			return this.dragPosition ?? this.announcedPosition;
		},
		progressValue(): number
		{
			return Math.round(this.progressPosition);
		},
		progressMax(): number
		{
			return Math.round(this.duration);
		},
		progressText(): string
		{
			return this.loc('IM_PLAYER_BAR_PROGRESS_VALUE', {
				'#CURRENT#': Utils.date.formatMediaDurationTime(this.progressPosition),
				'#TOTAL#': this.durationText,
			});
		},
		progressStyle(): {[string]: string}
		{
			// the handle steps by whole seconds, so the fill follows the same grid
			const filled = this.progressMax > 0 ? Math.round(this.shownPosition) / this.progressMax : 0;

			return { '--im-player-bar__progress_filled': String(filled) };
		},
		controlsLayout(): string
		{
			return [Boolean(this.snapshot), this.shownTrackState, this.isSeekable].join('/');
		},
	},
	watch:
	{
		snapshot()
		{
			this.dragPosition = null;
			this.releasedDragPosition = null;
			this.syncAnnouncedPosition();
		},
		shownTrackState(state: string)
		{
			if (state === PlaybackTrackState.paused)
			{
				this.syncAnnouncedPosition();
			}
		},
	},
	created()
	{
		this.focusedControl = null;
		this.appliedControlsLayout = null;
		this.dragStartPosition = null;
		this.releasedDragPosition = null;
		this.syncAnnouncedPosition();
	},
	mounted()
	{
		this.appliedControlsLayout = this.controlsLayout;
	},
	beforeUpdate()
	{
		if (this.appliedControlsLayout === this.controlsLayout)
		{
			return;
		}

		this.focusedControl = this.getFocusedControl();
	},
	updated()
	{
		if (this.appliedControlsLayout === this.controlsLayout)
		{
			return;
		}

		this.appliedControlsLayout = this.controlsLayout;
		this.moveFocusOffTheGoneControl();
	},
	beforeUnmount()
	{
		this.focusedControl = this.getFocusedControl();
	},
	unmounted()
	{
		// the focus history of FocusMonitor keeps offering the control until it leaves the document
		if (this.focusedControl)
		{
			FocusMonitor.Instance.restoreFocus();
		}
	},
	methods:
	{
		syncAnnouncedPosition()
		{
			this.announcedPosition = this.position;
		},
		getFocusedControl(): ?HTMLElement
		{
			const container = this.$refs.container;
			const focused = FocusNavigator.getActiveElement(container);

			return container?.contains(focused) ? focused : null;
		},
		moveFocusOffTheGoneControl()
		{
			const goneControl = this.focusedControl;

			this.focusedControl = null;

			if (!goneControl || !this.hasControlGone(goneControl))
			{
				return;
			}

			const container = this.$refs.container;

			if (!container)
			{
				FocusMonitor.Instance.restoreFocus();

				return;
			}

			FocusNavigator.focusFirst(container, { preventScroll: true, accept: isNamedControl });
		},
		// Chromium drops the focus of a control disabled in place, Firefox and WebKit leave it there
		hasControlGone(control: HTMLElement): boolean
		{
			if (FocusNavigator.isFocusLost())
			{
				return true;
			}

			return control.disabled === true && FocusNavigator.getActiveElement(control) === control;
		},
		togglePlayback()
		{
			if (this.isPlaying)
			{
				this.playbackService.pause(PlaybackPauseReason.manual);

				return;
			}

			this.playbackService.resume();
		},
		retryPlayback()
		{
			this.playbackService.resume();
		},
		changeRate()
		{
			this.playbackService.setRate(PlaybackRate.getNext(this.rate));
		},
		seekTo(time: number)
		{
			if (this.duration <= 0)
			{
				return;
			}

			this.announcedPosition = Math.min(Math.max(time, 0), this.duration);
			this.playbackService.seek(this.announcedPosition);
		},
		handleProgressPointerDown(event: PointerEvent)
		{
			if (!this.isSeekable)
			{
				return;
			}

			this.dragStartPosition = Number(event.target.value);
			this.dragPosition = this.dragStartPosition;
		},
		handleProgressInput(event: InputEvent)
		{
			this.dragPosition = Number(event.target.value);
		},
		handleProgressChange(event: Event)
		{
			const position = Number(event.target.value);
			const isReleasedByPointer = position === this.releasedDragPosition;

			this.releasedDragPosition = null;

			if (!isReleasedByPointer)
			{
				this.finishDrag(position);
			}
		},
		/*
		 * Browsers fire change and pointerup in either order. Whichever comes first seeks, and a pointerup
		 * that moved the handle leaves its position for the change that is still to come.
		 */
		handleProgressPointerUp(event: PointerEvent)
		{
			if (this.dragPosition === null)
			{
				return;
			}

			const position = Number(event.target.value);

			if (position === this.dragStartPosition)
			{
				this.dragPosition = null;

				return;
			}

			this.releasedDragPosition = position;
			this.finishDrag(position);
		},
		handleProgressPointerCancel()
		{
			this.dragPosition = null;
		},
		finishDrag(position: number)
		{
			this.dragPosition = null;
			this.seekTo(position);
		},
		handleProgressKeydown(event: KeyboardEvent)
		{
			if (PageKeys.has(event.key))
			{
				event.preventDefault();

				return;
			}

			const time = this.getTimeByKey(event.key);

			if (time === null)
			{
				return;
			}

			event.preventDefault();
			this.seekTo(time);
		},
		getTimeByKey(key: string): ?number
		{
			if (SeekBackwardKeys.has(key))
			{
				return this.position - SeekStepSeconds;
			}

			if (SeekForwardKeys.has(key))
			{
				return this.position + SeekStepSeconds;
			}

			if (key === 'Home')
			{
				return 0;
			}

			if (key === 'End')
			{
				return this.duration;
			}

			return null;
		},
		goToSource()
		{
			const { messageId, dialogId } = this.snapshot;

			this.getEmitter().emit(EventType.dialog.goToMessageContext, { messageId, dialogId });
		},
		close()
		{
			this.playbackService.close();
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string, replacements: {[string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			v-if="snapshot"
			ref="container"
			class="bx-im-player-bar__container"
			role="region"
			:aria-label="loc('IM_PLAYER_BAR_REGION')"
			data-testid="im-player-bar"
		>
			<input
				type="range"
				tabindex="0"
				class="bx-im-player-bar__progress --focus-visible"
				min="0"
				step="1"
				:max="progressMax"
				:value="shownPosition"
				:disabled="!isSeekable"
				:style="progressStyle"
				:aria-label="loc('IM_PLAYER_BAR_PROGRESS')"
				:aria-valuenow="progressValue"
				:aria-valuetext="progressText"
				data-testid="im-player-bar-progress"
				@focus="syncAnnouncedPosition"
				@pointerdown="handleProgressPointerDown"
				@pointerup="handleProgressPointerUp"
				@pointercancel="handleProgressPointerCancel"
				@input="handleProgressInput"
				@change="handleProgressChange"
				@keydown="handleProgressKeydown"
			/>
			<button
				type="button"
				tabindex="0"
				class="bx-im-player-bar__play --ui-hoverable --focus-visible"
				:aria-label="playbackActionText"
				:disabled="!isPlayable && !isLoading"
				data-testid="im-player-bar-play"
				@click="togglePlayback"
			>
				<BIcon
					v-if="isWaitingForSource"
					:name="Animated.LOADER_WAIT"
					:size="22"
					data-testid="im-player-bar-loader"
				/>
				<BIcon v-else :name="isPlaying ? Solid.PAUSE : Solid.PLAY" :size="18" />
			</button>
			<div class="bx-im-player-bar__rows">
				<button
					type="button"
					tabindex="0"
					class="bx-im-player-bar__source --focus-visible"
					:aria-label="sourceName"
					:aria-describedby="sourceActionId"
					:disabled="!isSourceReachable"
					data-testid="im-player-bar-source"
					@click="goToSource"
				>
					<TextSm
						accent
						class="bx-im-player-bar__source_author"
						wrap="truncate"
						data-testid="im-player-bar-author"
					>{{ snapshot.authorName }}</TextSm>
					<TextSm
						v-if="chatTitle"
						class="bx-im-player-bar__source_preposition"
						data-testid="im-player-bar-preposition"
					>{{ loc('IM_PLAYER_BAR_SOURCE_IN_CHAT') }}</TextSm>
					<TextSm
						v-if="chatTitle"
						class="bx-im-player-bar__source_chat"
						wrap="truncate"
						data-testid="im-player-bar-chat"
					>{{ chatTitle }}</TextSm>
				</button>
				<span
					:id="sourceActionId"
					hidden
					data-testid="im-player-bar-source-action"
				>{{ loc('IM_PLAYER_BAR_ACTION_GO_TO_MESSAGE') }}</span>
				<div class="bx-im-player-bar__meta">
					<div
						v-if="isPlayable"
						class="bx-im-player-bar__time"
						data-testid="im-player-bar-time"
					>
						<TextXs class="bx-im-player-bar__time_position">{{ positionText }}</TextXs>
						<TextXs class="bx-im-player-bar__time_duration">{{ ' / ' + durationText }}</TextXs>
					</div>
					<button
						type="button"
						tabindex="0"
						class="bx-im-player-bar__action --rate --focus-visible"
						:aria-label="rateActionText"
						data-testid="im-player-bar-rate"
						@click="changeRate"
					>
						<TextXs accent>{{ rateText }}</TextXs>
					</button>
					<TrackState
						:state="shownTrackState"
						:src="snapshot.src"
						:isQueueEnded="isQueueEnded"
						@retry="retryPlayback"
					/>
					<button
						type="button"
						tabindex="0"
						class="bx-im-player-bar__action --close --focus-visible"
						:aria-label="loc('IM_PLAYER_BAR_ACTION_CLOSE')"
						data-testid="im-player-bar-close"
						@click="close"
					>
						<BIcon hoverable :name="Outline.CROSS_M" :size="24" />
					</button>
				</div>
			</div>
		</div>
	`,
};
