/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, ui_a11y, ui_iconSet_api_vue, ui_iconSet_animated, ui_iconSet_outline, ui_iconSet_solid, ui_system_typography_vue, im_v2_const, im_v2_css_classes, im_v2_lib_playback, im_v2_lib_utils, ui_vue3_components_button) {
	'use strict';

	const StatePhraseCodeByTrackState = {
		[im_v2_const.PlaybackTrackState.loading]: 'IM_PLAYER_BAR_STATE_LOADING',
		[im_v2_const.PlaybackTrackState.loadingError]: 'IM_PLAYER_BAR_STATE_LOADING_ERROR',
		[im_v2_const.PlaybackTrackState.unsupportedFormat]: 'IM_PLAYER_BAR_STATE_UNSUPPORTED_FORMAT',
		[im_v2_const.PlaybackTrackState.fileProcessing]: 'IM_PLAYER_BAR_STATE_FILE_PROCESSING',
		[im_v2_const.PlaybackTrackState.accessDenied]: 'IM_PLAYER_BAR_STATE_ACCESS_DENIED',
		[im_v2_const.PlaybackTrackState.messageDeleted]: 'IM_PLAYER_BAR_STATE_MESSAGE_DELETED',
		[im_v2_const.PlaybackTrackState.fileDeleted]: 'IM_PLAYER_BAR_STATE_FILE_DELETED',
		default: ''
	};

	// @vue/component
	const TrackState = {
		name: 'PlayerBarTrackState',
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			state: {
				type: String,
				required: true
			},
			src: {
				type: String,
				default: ''
			},
			isQueueEnded: {
				type: Boolean,
				default: false
			}
		},
		emits: ['retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			statePhraseCode() {
				return StatePhraseCodeByTrackState[this.state] ?? StatePhraseCodeByTrackState.default;
			},
			stateText() {
				return this.statePhraseCode === '' ? '' : this.loc(this.statePhraseCode);
			},
			isRetryAvailable() {
				return this.state === im_v2_const.PlaybackTrackState.loadingError;
			},
			isDownloadAvailable() {
				return this.state === im_v2_const.PlaybackTrackState.unsupportedFormat && this.src !== '';
			}
		},
		watch: {
			// the end of the queue looks like a pause, so it is only told to a screen reader
			isQueueEnded(isEnded) {
				if (isEnded) {
					ui_a11y.LiveAnnouncer.announce(this.loc('IM_PLAYER_BAR_STATE_QUEUE_ENDED'));
				}
			}
		},
		mounted() {
			if (this.stateText === '') {
				return;
			}
			ui_a11y.LiveAnnouncer.announce(this.stateText);
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-player-bar__track-state"
			data-testid="im-player-bar-track-state"
		>
			<TextXs class="bx-im-player-bar__track-state_text" wrap="truncate" role="status">
				{{ stateText }}
			</TextXs>
			<UiButton
				v-if="isRetryAvailable"
				:text="loc('IM_PLAYER_BAR_ACTION_RETRY')"
				:size="ButtonSize.EXTRA_SMALL"
				:style="AirButtonStyle.PLAIN_ACCENT"
				:dataset="{ testid: 'im-player-bar-retry' }"
				@click="$emit('retry')"
			/>
			<UiButton
				v-if="isDownloadAvailable"
				:text="loc('IM_PLAYER_BAR_ACTION_DOWNLOAD')"
				:size="ButtonSize.EXTRA_SMALL"
				:style="AirButtonStyle.PLAIN_ACCENT"
				:link="src"
				:dataset="{ testid: 'im-player-bar-download' }"
			/>
		</div>
	`
	};

	const PlayableStates = new Set([im_v2_const.PlaybackTrackState.playing, im_v2_const.PlaybackTrackState.paused]);
	const LostSourceStates = new Set([im_v2_const.PlaybackTrackState.accessDenied, im_v2_const.PlaybackTrackState.messageDeleted, im_v2_const.PlaybackTrackState.fileDeleted]);
	const SeekStepSeconds = 5;
	const SeekBackwardKeys = new Set(['ArrowLeft', 'ArrowDown']);
	const SeekForwardKeys = new Set(['ArrowRight', 'ArrowUp']);
	const PageKeys = new Set(['PageUp', 'PageDown']);
	const isNamedControl = element => {
		return element.hasAttribute('aria-label') || element.textContent.trim() !== '';
	};

	// @vue/component
	const PlayerBar = {
		name: 'PlayerBar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			TrackState
		},
		setup() {
			return {
				Animated: ui_iconSet_api_vue.Animated,
				Outline: ui_iconSet_api_vue.Outline,
				Solid: ui_iconSet_api_vue.Solid,
				sourceActionId: `bx-im-player-bar-source-action-${im_v2_lib_utils.Utils.text.getUuidV4()}`
			};
		},
		data() {
			return {
				announcedPosition: 0,
				dragPosition: null
			};
		},
		computed: {
			playbackService() {
				return im_v2_lib_playback.PlaybackService.getInstance();
			},
			snapshot() {
				return this.playbackService.getSnapshot();
			},
			playbackState() {
				return this.playbackService.getState();
			},
			queueState() {
				return im_v2_lib_playback.PlaybackQueue.getInstance().getState();
			},
			// the ended record is paused for the service, while the queue is still fetching the next one
			shownTrackState() {
				if (this.queueState.phase === im_v2_lib_playback.PlaybackQueuePhase.awaitingPortion) {
					return im_v2_const.PlaybackTrackState.loading;
				}
				return this.playbackState.trackState;
			},
			isQueueEnded() {
				return this.queueState.phase === im_v2_lib_playback.PlaybackQueuePhase.stopped && this.queueState.stopReason === im_v2_lib_playback.PlaybackQueueStopReason.endOfHistory;
			},
			isPlaying() {
				return this.shownTrackState === im_v2_const.PlaybackTrackState.playing;
			},
			isPlayable() {
				return PlayableStates.has(this.shownTrackState);
			},
			isLoading() {
				return this.shownTrackState === im_v2_const.PlaybackTrackState.loading;
			},
			isWaitingForSource() {
				return this.isLoading || this.shownTrackState === im_v2_const.PlaybackTrackState.fileProcessing;
			},
			isSourceReachable() {
				return !LostSourceStates.has(this.shownTrackState);
			},
			isSeekable() {
				return this.isPlayable && this.duration > 0;
			},
			duration() {
				return this.snapshot?.duration ?? 0;
			},
			position() {
				return this.playbackState.position;
			},
			shownPosition() {
				return this.dragPosition ?? this.position;
			},
			rate() {
				return this.playbackState.rate;
			},
			chatTitle() {
				return this.$store.getters['chats/get'](this.snapshot?.dialogId)?.name ?? '';
			},
			trackTypeText() {
				if (this.snapshot?.isVideoNote) {
					return this.loc('IM_PLAYER_BAR_TRACK_TYPE_VIDEO_NOTE');
				}
				return this.snapshot?.isVoiceNote ? this.loc('IM_PLAYER_BAR_TRACK_TYPE_VOICE_NOTE') : this.loc('IM_PLAYER_BAR_TRACK_TYPE_AUDIO_FILE');
			},
			sourceName() {
				const replacements = {
					'#TYPE#': this.trackTypeText,
					'#AUTHOR#': this.snapshot.authorName
				};
				if (this.chatTitle === '') {
					return this.loc('IM_PLAYER_BAR_SOURCE_NAME_WITHOUT_CHAT', replacements);
				}
				return this.loc('IM_PLAYER_BAR_SOURCE_NAME', {
					...replacements,
					'#CHAT#': this.chatTitle
				});
			},
			positionText() {
				return im_v2_lib_utils.Utils.date.formatMediaDurationTime(this.shownPosition);
			},
			durationText() {
				return im_v2_lib_utils.Utils.date.formatMediaDurationTime(this.duration);
			},
			playbackActionText() {
				return this.isPlaying ? this.loc('IM_PLAYER_BAR_ACTION_PAUSE') : this.loc('IM_PLAYER_BAR_ACTION_PLAY');
			},
			rateText() {
				return `${this.rate}x`;
			},
			rateActionText() {
				return this.loc('IM_PLAYER_BAR_ACTION_RATE', {
					'#RATE#': this.rateText
				});
			},
			progressPosition() {
				return this.dragPosition ?? this.announcedPosition;
			},
			progressValue() {
				return Math.round(this.progressPosition);
			},
			progressMax() {
				return Math.round(this.duration);
			},
			progressText() {
				return this.loc('IM_PLAYER_BAR_PROGRESS_VALUE', {
					'#CURRENT#': im_v2_lib_utils.Utils.date.formatMediaDurationTime(this.progressPosition),
					'#TOTAL#': this.durationText
				});
			},
			progressStyle() {
				// the handle steps by whole seconds, so the fill follows the same grid
				const filled = this.progressMax > 0 ? Math.round(this.shownPosition) / this.progressMax : 0;
				return {
					'--im-player-bar__progress_filled': String(filled)
				};
			},
			controlsLayout() {
				return [Boolean(this.snapshot), this.shownTrackState, this.isSeekable].join('/');
			}
		},
		watch: {
			snapshot() {
				this.dragPosition = null;
				this.releasedDragPosition = null;
				this.syncAnnouncedPosition();
			},
			shownTrackState(state) {
				if (state === im_v2_const.PlaybackTrackState.paused) {
					this.syncAnnouncedPosition();
				}
			}
		},
		created() {
			this.focusedControl = null;
			this.appliedControlsLayout = null;
			this.dragStartPosition = null;
			this.releasedDragPosition = null;
			this.syncAnnouncedPosition();
		},
		mounted() {
			this.appliedControlsLayout = this.controlsLayout;
		},
		beforeUpdate() {
			if (this.appliedControlsLayout === this.controlsLayout) {
				return;
			}
			this.focusedControl = this.getFocusedControl();
		},
		updated() {
			if (this.appliedControlsLayout === this.controlsLayout) {
				return;
			}
			this.appliedControlsLayout = this.controlsLayout;
			this.moveFocusOffTheGoneControl();
		},
		beforeUnmount() {
			this.focusedControl = this.getFocusedControl();
		},
		unmounted() {
			// the focus history of FocusMonitor keeps offering the control until it leaves the document
			if (this.focusedControl) {
				ui_a11y.FocusMonitor.Instance.restoreFocus();
			}
		},
		methods: {
			syncAnnouncedPosition() {
				this.announcedPosition = this.position;
			},
			getFocusedControl() {
				const container = this.$refs.container;
				const focused = ui_a11y.FocusNavigator.getActiveElement(container);
				return container?.contains(focused) ? focused : null;
			},
			moveFocusOffTheGoneControl() {
				const goneControl = this.focusedControl;
				this.focusedControl = null;
				if (!goneControl || !this.hasControlGone(goneControl)) {
					return;
				}
				const container = this.$refs.container;
				if (!container) {
					ui_a11y.FocusMonitor.Instance.restoreFocus();
					return;
				}
				ui_a11y.FocusNavigator.focusFirst(container, {
					preventScroll: true,
					accept: isNamedControl
				});
			},
			// Chromium drops the focus of a control disabled in place, Firefox and WebKit leave it there
			hasControlGone(control) {
				if (ui_a11y.FocusNavigator.isFocusLost()) {
					return true;
				}
				return control.disabled === true && ui_a11y.FocusNavigator.getActiveElement(control) === control;
			},
			togglePlayback() {
				if (this.isPlaying) {
					this.playbackService.pause(im_v2_lib_playback.PlaybackPauseReason.manual);
					return;
				}
				this.playbackService.resume();
			},
			retryPlayback() {
				this.playbackService.resume();
			},
			changeRate() {
				this.playbackService.setRate(im_v2_lib_playback.PlaybackRate.getNext(this.rate));
			},
			seekTo(time) {
				if (this.duration <= 0) {
					return;
				}
				this.announcedPosition = Math.min(Math.max(time, 0), this.duration);
				this.playbackService.seek(this.announcedPosition);
			},
			handleProgressPointerDown(event) {
				if (!this.isSeekable) {
					return;
				}
				this.dragStartPosition = Number(event.target.value);
				this.dragPosition = this.dragStartPosition;
			},
			handleProgressInput(event) {
				this.dragPosition = Number(event.target.value);
			},
			handleProgressChange(event) {
				const position = Number(event.target.value);
				const isReleasedByPointer = position === this.releasedDragPosition;
				this.releasedDragPosition = null;
				if (!isReleasedByPointer) {
					this.finishDrag(position);
				}
			},
			/*
			 * Browsers fire change and pointerup in either order. Whichever comes first seeks, and a pointerup
			 * that moved the handle leaves its position for the change that is still to come.
			 */
			handleProgressPointerUp(event) {
				if (this.dragPosition === null) {
					return;
				}
				const position = Number(event.target.value);
				if (position === this.dragStartPosition) {
					this.dragPosition = null;
					return;
				}
				this.releasedDragPosition = position;
				this.finishDrag(position);
			},
			handleProgressPointerCancel() {
				this.dragPosition = null;
			},
			finishDrag(position) {
				this.dragPosition = null;
				this.seekTo(position);
			},
			handleProgressKeydown(event) {
				if (PageKeys.has(event.key)) {
					event.preventDefault();
					return;
				}
				const time = this.getTimeByKey(event.key);
				if (time === null) {
					return;
				}
				event.preventDefault();
				this.seekTo(time);
			},
			getTimeByKey(key) {
				if (SeekBackwardKeys.has(key)) {
					return this.position - SeekStepSeconds;
				}
				if (SeekForwardKeys.has(key)) {
					return this.position + SeekStepSeconds;
				}
				if (key === 'Home') {
					return 0;
				}
				if (key === 'End') {
					return this.duration;
				}
				return null;
			},
			goToSource() {
				const {
					messageId,
					dialogId
				} = this.snapshot;
				this.getEmitter().emit(im_v2_const.EventType.dialog.goToMessageContext, {
					messageId,
					dialogId
				});
			},
			close() {
				this.playbackService.close();
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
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
	`
	};

	exports.PlayerBar = PlayerBar;

})(this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {}, BX.UI.Accessibility, BX.UI.IconSet, window, window, window, BX.UI.System.Typography.Vue, BX.Messenger.v2.Const, BX.Messenger.v2.Css, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Vue3.Components);
//# sourceMappingURL=player-bar.bundle.js.map
