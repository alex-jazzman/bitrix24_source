/**
 * Bitrix UI
 * Audio player Vue component
 *
 * @package bitrix
 * @subpackage ui
 * @copyright 2001-2021 Bitrix
 */

import 'ui.fonts.opensans';
import 'ui.design-tokens.air';
import 'ui.icon-set.outline';
import "./audioplayer.css";
import 'main.polyfill.intersectionobserver';

import { Dom, Event, Loc } from 'main.core';
import 'main.popup';
import { BitrixVue, Comment, Fragment, Text } from 'ui.vue3';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { TranscriptionButton, TranscriptionState } from './components/transcription-button.ts';

export { TranscriptionState };

const defaultPlaybackRateValues = [0.5, 0.7, 1, 1.2, 1.5, 1.7, 2];

const State = Object.freeze({
	play: 'play',
	pause: 'pause',
	stop: 'stop',
	none: 'none',
});
export {State as AudioPlayerState};

export const AudioPlayer = BitrixVue.mutableComponent('ui-audioplayer',
{
		components: { TranscriptionButton },
	props:
	{
		id: { default: 0 },
		src: { default: '' },
		autoPlayNext: { default: true },
		background: { default: 'light' },
		showSeekBar: { type: Boolean, default: true },
		compactHeight: { type: Number, default: 36 },
		showPlaybackRate: { type: Boolean, default: false },
		showRecordName: { type: Boolean, default: false },
		showAdditionalAction: { type: Boolean, default: false },
		showTranscriptionButton: { type: Boolean, default: false },
		transcriptionState: { type: [String, null], default: null },
		showCurrentTimeBeforeStart: { type: Boolean, default: true },
		showCloseButton: { type: Boolean, default: false },
		playbackRateValues: {
			type: Array,
			default: () => defaultPlaybackRateValues,
		},
		recordName: { type: String, default: '' },
		additionalActionComponent: { type: [String, Object, Function], default: null },
		additionalActionProps: { type: Object, default: () => ({}) },
		additionalActionEvents: { type: Object, default: () => ({}) },
		context: { default: () => window },
	},
		emits: ['close', 'transcript'],
	data()
	{
		return {
			isDark: false,
			preload: "none",
			loaded: false,
			loading: false,
			playAfterLoad: false,
			state: State.none,
			progress: 0,
			progressInPixel: 0,
			seek: 0,
			timeCurrent: 0,
			timeTotal: 0,
				playbackRate: 1,
				isPlaybackRateMenuShown: false,
		}
	},
	created()
	{
		this.preloadRequestSent = false;
		this.registeredId = 0;

		this.registerPlayer(this.id);
		this.$Bitrix.eventEmitter.subscribe('ui:audioplayer:play', this.onPlay);
		this.$Bitrix.eventEmitter.subscribe('ui:audioplayer:stop', this.onStop);
		this.$Bitrix.eventEmitter.subscribe('ui:audioplayer:pause', this.onPause);
		this.$Bitrix.eventEmitter.subscribe('ui:audioplayer:preload', this.onPreload);
		EventEmitter.subscribe('ui:audioplayer:pause', this.onPause);

		this.isDark = this.background === 'dark';
	},
	mounted()
	{
		this.getObserver().observe(this.$refs.body);
	},
	beforeUnmount()
	{
		this.unregisterPlayer();

		this.$Bitrix.eventEmitter.unsubscribe('ui:audioplayer:play', this.onPlay);
		this.$Bitrix.eventEmitter.unsubscribe('ui:audioplayer:stop', this.onStop);
		this.$Bitrix.eventEmitter.unsubscribe('ui:audioplayer:pause', this.onPause);
		this.$Bitrix.eventEmitter.unsubscribe('ui:audioplayer:preload', this.onPreload);
		EventEmitter.unsubscribe('ui:audioplayer:pause', this.onPause);

			this.cancelSeeking();
			this.destroyPlaybackRateMenu();
		this.getObserver().unobserve(this.$refs.body);
	},
	watch:
	{
		id(value)
		{
			this.registerPlayer(value);
		},
		progress(value)
		{
			if (value > 70)
			{
				this.preloadNext();
			}
		},
	},
	methods:
	{
		loadFile(play = false)
		{
			if (this.loaded)
			{
				return true;
			}

			if (this.loading && !play)
			{
				return true;
			}

			this.preload = 'auto';

			if (play)
			{
				this.loading = true;

				if (this.source())
				{
					this.source().play();
				}
			}

			return true;
		},
		clickToButton()
		{
			if (!this.src)
			{
				return false;
			}

			if (this.state === State.play)
			{
				this.pause();
			}
			else
			{
				this.play();
			}
		},
		play()
		{
			if (!this.loaded)
			{
				this.loadFile(true);
				return false;
			}

			this.source().play();
		},
		pause()
		{
			this.source().pause();
		},
		stop()
		{
			this.state = State.stop;
			this.source().pause();
		},
		setPosition(event)
		{
			if (!this.showSeekBar || !this.$refs.track)
			{
				return false;
			}

			if (!this.loaded)
			{
				this.loadFile(true);
				return false;
			}

			let pixelPerPercent = this.$refs.track.offsetWidth / 100;

			this.setProgress(this.seek / pixelPerPercent, this.seek);

			if (this.state !== State.play)
			{
				this.state = State.pause;
			}

			this.play();
			this.source().currentTime = this.timeTotal/100*this.progress;
		},
		startSeeking(event: MouseEvent): void
		{
			if (event.button !== 0 || !this.loaded || !this.showSeekBar || !this.$refs.track || !this.source())
			{
				return;
			}

			event.preventDefault();
			this.cancelSeeking();
			this.seekingDocument = this.$refs.track.ownerDocument;
			Event.bind(this.seekingDocument, 'mousemove', this.updateSeeking);
			Event.bind(this.seekingDocument, 'mouseup', this.finishSeeking);
			this.source().pause();
			this.updateSeeking(event);
		},
		updateSeeking(event: MouseEvent): void
		{
			if (!this.seekingDocument || !this.showSeekBar || !this.$refs.track || !this.source())
			{
				return;
			}

			const { left, width } = this.$refs.track.getBoundingClientRect();
			if (width <= 0)
			{
				return;
			}

			this.seek = Math.min(width, Math.max(0, event.clientX - left));
			this.setProgress(100 * this.seek / width, this.seek);
			this.timeCurrent = this.timeTotal / 100 * this.progress;
			this.source().currentTime = this.timeCurrent;
			event.preventDefault();
		},
		finishSeeking(event: MouseEvent): void
		{
			this.updateSeeking(event);
			this.cancelSeeking();
			this.play();
		},
		cancelSeeking(): void
		{
			if (!this.seekingDocument)
			{
				return;
			}

			Event.unbind(this.seekingDocument, 'mousemove', this.updateSeeking);
			Event.unbind(this.seekingDocument, 'mouseup', this.finishSeeking);
			this.seekingDocument = null;
		},
		seeking(event)
		{
			if (!this.loaded)
			{
				return false;
			}

			this.seek = event.offsetX > 0? event.offsetX: 0;

			return true;
		},
		seekFromControl(event: KeyboardEvent): void
		{
			if (
				event.altKey
				|| event.ctrlKey
				|| event.metaKey
				|| event.shiftKey
				|| !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
				|| !this.loaded
			)
			{
				return;
			}

			this.seekByKeyboard(event);
		},
		seekByKeyboard(event: KeyboardEvent): void
		{
			const keyActions = {
				ArrowLeft: () => this.timeCurrent - 5,
				ArrowDown: () => this.timeCurrent - 5,
				ArrowRight: () => this.timeCurrent + 5,
				ArrowUp: () => this.timeCurrent + 5,
				Home: () => 0,
				End: () => this.timeTotal,
			};

			if (!keyActions[event.key])
			{
				return;
			}

			event.preventDefault();
			if (!this.loaded || !this.source() || this.timeTotal <= 0)
			{
				return;
			}

			const time = Math.min(this.timeTotal, Math.max(0, keyActions[event.key]()));
			this.source().currentTime = time;
			this.timeCurrent = time;
			this.setProgress(100 / this.timeTotal * time);
		},
		setProgress(percent, pixel = -1)
		{
			this.progress = percent;
			if (!this.showSeekBar || !this.$refs.track)
			{
				this.progressInPixel = 0;

				return;
			}

			this.progressInPixel = pixel > 0? pixel: Math.round(this.$refs.track.offsetWidth / 100 * percent);
		},
		changePlaybackRate(playbackRate: number): void
		{
			this.playbackRate = playbackRate;

			if (this.source())
			{
				this.source().playbackRate = playbackRate;
			}
		},
		createPlaybackRateMenuItem(options = {}): Object
		{
			const rate = options.rate || 1;
			const text = options.text || '';
			const isActive = options.isActive || false;
			const className = `playback-speed-menu-item ${isActive ? 'menu-popup-item-accept-sm' : ''}`;

			return {
				text,
				className,
				onclick: (event, item): true => {
					this.changePlaybackRate(rate);
					item.menuWindow.popupWindow.close();

					return true;
				},
			};
		},
		getPlaybackRateOptionText(rate: number): string
		{
			return this.isFloat(rate) ? `${rate}x` : `${rate}.0x`;
		},
		showPlaybackRateMenu(): void
		{
			if (this.menu && this.menu.getPopupWindow().isShown())
			{
				return;
			}

			this.menu = new this.context.BX.Main.Menu({
				id: this.playbackRateMenuId,
				ariaLabel: this.playbackRateButtonAriaLabel,
				className: 'ui-vue-audioplayer-playback-speed-menu-scope',
				width: 100,
				bindElement: this.$refs.playbackRateButtonContainer,
				focusTrap: true,
				events: {
					onPopupShow: () => {
						this.isPlaybackRateMenuShown = true;
						const { width: buttonWidth } = Dom.getPosition(this.$refs.playbackRateButtonContainer);
						const popupWindow = this.menu.getPopupWindow();

						popupWindow.setOffset({ offsetLeft: buttonWidth / 2 });
						popupWindow.adjustPosition();
					},
					onPopupClose: () => {
						this.destroyPlaybackRateMenu(true);
					},
				},
				angle: { position: 'top' },
				offsetLeft: 0,
				items: this.playbackRateMenuItems,
			});

			this.menu.show();
		},
		destroyPlaybackRateMenu(restoreFocus = false): void
		{
			const menu = this.menu;
			if (!menu)
			{
				return;
			}

			this.menu = null;
			this.isPlaybackRateMenuShown = false;
			menu.destroy();

			if (restoreFocus)
			{
				this.$nextTick(() => this.$refs.playbackRateButtonContainer?.focus());
			}
		},
		isFloat(value: number): boolean
		{
			return value % 1 !== 0;
		},
		emitClose(): void
		{
			this.$emit('close');
		},
		emitTranscript(): void
		{
			if (
				!this.showTranscriptionButton
				|| !this.$refs.transcriptionButton
				|| ![TranscriptionState.empty, TranscriptionState.success].includes(this.effectiveTranscriptionState)
			)
			{
				return;
			}

			this.$emit('transcript');
		},
		hasGenericAdditionalAction(): boolean
		{
			return this.showAdditionalAction && Boolean(
				this.additionalActionComponent
				|| this.hasActionSlotContent(this.$slots['additional-action']?.() || []),
			);
		},
		showBuiltinTranscription(): boolean
		{
			return !this.hasGenericAdditionalAction()
				&& this.showTranscriptionButton
				&& Object.values(TranscriptionState).includes(this.effectiveTranscriptionState);
		},
		showAction(): boolean
		{
			return this.hasGenericAdditionalAction() || this.showBuiltinTranscription();
		},
		showRightControls(): boolean
		{
			return this.showPlaybackRate
				|| this.showAction()
				|| this.showCloseButton;
		},
		containerStyle(): { [key: string]: string }
		{
			if (this.showSeekBar || this.showRightControls())
			{
				return {};
			}

			const height = Number.isFinite(this.compactHeight) && this.compactHeight >= 20 ? this.compactHeight : 36;

			return {
				'--ui-vue-audioplayer-height': `${height}px`,
				'--ui-vue-audioplayer-control-icon-size': `${Math.min(24, height - 8)}px`,
				'--ui-vue-audioplayer-loader-size': `${height / 2}px`,
			};
		},
		hasActionSlotContent(nodes): boolean
		{
			return nodes.some((node) => {
				if (node.type === Comment)
				{
					return false;
				}

				if (node.type === Fragment)
				{
					return this.hasActionSlotContent(node.children || []);
				}

				return node.type !== Text || node.children.trim().length > 0;
			});
		},
		formatTime(second)
		{
			second = Math.floor(second);

			const hour = Math.floor(second/60/60);
			if (hour > 0)
			{
				second -= hour*60*60;
			}

			const minute = Math.floor(second/60);
			if (minute > 0)
			{
				second -= minute*60;
			}

			return (hour > 0? hour+':': '')
					+ (hour > 0? minute.toString().padStart(2, "0")+':': minute+':')
					+ second.toString().padStart(2, "0")
		},
		registerPlayer(id)
		{
			if (id <= 0)
			{
				return false;
			}



			this.unregisterPlayer();

			this.$Bitrix.Data.set('ui:audioplayer:id', [...new Set([...this.$Bitrix.Data.get('ui:audioplayer:id', []), id])].sort((a, b) => a - b));

			this.registeredId = id;

			return true;
		},
		unregisterPlayer()
		{
			if (!this.registeredId)
			{
				return true;
			}

			this.$Bitrix.Data.get('ui:audioplayer:id', this.$Bitrix.Data.get('ui:audioplayer:id', []).filter(id => id !== this.registeredId));

			this.registeredId = 0;

			return true;
		},
		playNext()
		{
			if (!this.registeredId || !this.autoPlayNext)
			{
				return false;
			}

			const nextId = this.$Bitrix.Data.get('ui:audioplayer:id', []).filter(id => id > this.registeredId).slice(0, 1)[0];
			if (nextId)
			{
				this.$Bitrix.eventEmitter.emit('ui:audioplayer:play', {id: nextId, start: true});
			}

			return true;
		},
		preloadNext()
		{
			if (this.preloadRequestSent)
			{
				return true;
			}

			if (!this.registeredId || !this.autoPlayNext)
			{
				return false;
			}

			this.preloadRequestSent = true;

			const nextId = this.$Bitrix.Data.get('ui:audioplayer:id', []).filter(id => id > this.registeredId).slice(0, 1)[0];
			if (nextId)
			{
				this.$Bitrix.eventEmitter.emit('ui:audioplayer:preload', {id: nextId});
			}

			return true;
		},
		onPlay(event: BaseEvent)
		{
			const data = event.getData();

			if (data.id !== this.id)
			{
				return false;
			}

			if (data.start)
			{
				this.stop();
			}

			this.play();
		},
		onStop(event: BaseEvent)
		{
			const data = event.getData();

			if (data.initiator === this.id)
			{
				return false;
			}

			this.stop();
		},
		onPause(event: BaseEvent)
		{
			const data = event.getData();

			if (data.initiator === this.id)
			{
				return false;
			}

			this.pause();
		},
		onPreload(event: BaseEvent)
		{
			const data = event.getData();

			if (data.id !== this.id)
			{
				return false;
			}

			this.loadFile();
		},
		source()
		{
			return this.$refs.source;
		},
		audioEventRouter(eventName, event)
		{
			if (
				eventName === 'durationchange'
				|| eventName === 'loadeddata'
				|| eventName === 'loadedmetadata'
			)
			{
				if (!this.source())
				{
					return;
				}
				this.timeTotal = this.source().duration;
			}
			else if (
				eventName === 'abort'
				|| eventName === 'error'
			)
			{
				console.error('BxAudioPlayer: load failed', this.id, event);

				this.loading = false;
				this.state = State.none;
				this.timeTotal = 0;
				this.preload = 'none';
			}
			else if (
				eventName === 'canplaythrough'
			)
			{
				this.loading = false;
				this.loaded = true;
			}
			else if (eventName === 'timeupdate')
			{
				if (!this.source())
				{
					return;
				}

				this.timeCurrent = this.source().currentTime;

				this.setProgress(Math.round(100/this.timeTotal*this.timeCurrent));

				if (
					this.state === State.play
					&& this.timeCurrent >= this.timeTotal
				)
				{
					this.playNext();
				}
			}
			else if (eventName === 'pause')
			{
				if (this.state !== State.stop)
				{
					this.state = State.pause;
				}
			}
			else if (eventName === 'play')
			{
				this.state = State.play;

				if (this.state === State.stop)
				{
					this.progress = 0;
					this.timeCurrent = 0;
				}

				if (this.id > 0)
				{
					this.$Bitrix.eventEmitter.emit('ui:audioplayer:pause', {initiator: this.id});
					EventEmitter.emit('ui:audioplayer:pause', {initiator: this.id});
				}
			}
		},
		getObserver()
		{
			if (this.observer)
			{
				return this.observer;
			}

			this.observer = new IntersectionObserver((entries, observer) =>
			{
				entries.forEach((entry) =>
				{
					if (entry.isIntersecting)
					{
						if (this.preload === "none")
						{
							this.preload = "metadata";
							this.observer.unobserve(entry.target);
						}
					}
				});
			},{
				threshold: [0, 1]
			});

			return this.observer;
		}
	},
	computed:
	{
		State: () => State,
		effectiveTranscriptionState(): ?string
		{
			return this.transcriptionState;
		},
		containerClassname(): Array
		{
			return [
				'ui-vue-audioplayer-container',
				{
					'ui-vue-audioplayer-container-dark': this.isDark,
					'ui-vue-audioplayer-container-mobile': this.isMobile,
					'ui-vue-audioplayer-container-compact': !this.showSeekBar,
					'--ui-context-content-dark': this.isDark,
					'--ui-context-content-light': !this.isDark,
				},
			];
		},
		controlClassname(): Array
		{
			return [
				'ui-vue-audioplayer-control',
				{
					'ui-vue-audioplayer-control-loader': this.loading,
					'ui-vue-audioplayer-control-play': !this.loading && this.state !== State.play,
					'ui-vue-audioplayer-control-pause': !this.loading && this.state === State.play,
				},
			];
		},
		controlIconClassname(): Array
		{
			return [
				'ui-icon-set',
				this.state === State.play ? '--pause-l' : '--play-l',
			];
		},
		timeCurrentClassname(): Array
		{
			return ['ui-vue-audioplayer-time-current'];
		},
		totalTimeClassname(): Array
		{
			return ['ui-vue-audioplayer-timers-container'];
		},
		seekPosition()
		{
			return `left: clamp(0px, calc(${this.progress}% - 10px), calc(100% - 20px));`;
		},
		progressPosition()
		{
			if (!this.loaded || this.state === State.none)
			{
				return 'width: 0;';
			}

			return `width: ${this.progress}%;`;
		},
		labelTime()
		{
			if (!this.loaded && !this.timeTotal)
			{
				return '--:--';
			}

			let time;
			if (this.state === State.play)
			{
				time = this.timeTotal - this.timeCurrent;
			}
			else
			{
				time = this.timeTotal;
			}

			return this.formatTime(time);
		},
		formatTimeCurrent(): string
		{
			return this.formatTime(this.timeCurrent);
		},
		formatTimeTotal(): string
		{
			return this.formatTime(this.timeTotal);
		},
		showCurrentTime(): boolean
		{
			return this.showCurrentTimeBeforeStart || this.timeCurrent > 0;
		},
		playbackRateMenuItems(): Array
		{
			return this.playbackRateValues.map((rate) => {
				return this.createPlaybackRateMenuItem({
					text: this.getPlaybackRateOptionText(rate),
					rate,
					isActive: rate === this.playbackRate,
				});
			});
		},
		playbackRateIconClassname(): Array
		{
			const rate = String(this.playbackRate).replace('.', '_');

			return ['ui-icon-set', `--o-speed-${rate}`];
		},
		closeButtonAriaLabel(): string
		{
			return Loc.getMessage('UI_AUDIOPLAYER_CLOSE_ARIA');
		},
		controlAriaLabel(): string
		{
			if (this.loading)
			{
				return Loc.getMessage('UI_AUDIOPLAYER_LOADING_ARIA');
			}

			return Loc.getMessage(
				this.state === State.play ? 'UI_AUDIOPLAYER_PAUSE_ARIA' : 'UI_AUDIOPLAYER_PLAY_ARIA',
			);
		},
		seekBarAriaLabel(): string
		{
			return Loc.getMessage('UI_AUDIOPLAYER_SEEK_ARIA');
		},
		seekBarAriaValueText(): string
		{
			return Loc.getMessage('UI_AUDIOPLAYER_SEEK_VALUE_ARIA', {
				'#CURRENT#': this.formatTimeCurrent,
				'#TOTAL#': this.formatTimeTotal,
			});
		},
		playbackRateMenuId(): string
		{
			return `ui-audioplayer-playback-rate-${this.id}`;
		},
		playbackRateButtonAriaLabel(): string
		{
			const languageId = Loc.getMessage('LANGUAGE_ID');
			const locale = languageId === 'kz' ? 'kk' : languageId;
			const rate = new Intl.NumberFormat(locale || undefined, {
				minimumFractionDigits: 1,
				maximumFractionDigits: 20,
			}).format(this.playbackRate);

			return Loc.getMessage('UI_AUDIOPLAYER_PLAYBACK_RATE_ARIA', {
				'#RATE#': `${rate}x`,
			});
		},
		isMobile()
		{
			const UA = navigator.userAgent.toLowerCase();

			return (
				UA.includes('android')
				|| UA.includes('iphone')
				|| UA.includes('ipad')
				|| UA.includes('bitrixmobile')
			)
		},
	},
	template: `
		<div :class="containerClassname" :style="containerStyle()" ref="body" data-testid="ui-audioplayer">
			<div class="ui-vue-audioplayer-controls-container">
				<button
					type="button"
					:class="controlClassname"
					:aria-label="controlAriaLabel"
					@click="clickToButton"
					@keydown="seekFromControl"
				>
					<span :class="controlIconClassname"></span>
				</button>
			</div>
			<div class="ui-vue-audioplayer-timeline-container">
				<div
					v-if="showSeekBar"
					class="ui-vue-audioplayer-track-container"
					role="slider"
					tabindex="0"
					:aria-label="seekBarAriaLabel"
					:aria-disabled="!loaded || timeTotal <= 0"
					aria-valuemin="0"
					:aria-valuemax="Math.floor(timeTotal)"
					:aria-valuenow="Math.floor(timeCurrent)"
					:aria-valuetext="seekBarAriaValueText"
					@click="setPosition"
					@mousedown="startSeeking"
					@keydown="seekByKeyboard"
					ref="track"
					data-testid="ui-audioplayer-seek-bar"
				>
					<div class="ui-vue-audioplayer-track-mask"></div>
					<div class="ui-vue-audioplayer-track" :style="progressPosition"></div>
					<div class="ui-vue-audioplayer-track-seek" :style="seekPosition">
						<div
							ref="seek"
							class="ui-vue-audioplayer-track-seek-icon ui-vue-audioplayer-track-thumb"
						></div>
					</div>
					<div class="ui-vue-audioplayer-track-event" @mousemove="seeking"></div>
				</div>
				<div class="ui-vue-audioplayer-meta">
					<div :class="totalTimeClassname" data-testid="ui-audioplayer-time">
						<div
							v-if="showCurrentTime"
							ref="currentTime"
							:class="timeCurrentClassname"
							data-testid="ui-audioplayer-time-current"
						>{{ formatTimeCurrent }}</div>
						<span
							v-if="showCurrentTime"
							class="ui-vue-audioplayer-time-divider"
						>/</span>
						<div
							ref="totalTime"
							class="ui-vue-audioplayer-time-total"
							data-testid="ui-audioplayer-time-total"
						>
							{{ formatTimeTotal }}
						</div>
					</div>
					<div
						v-if="showRecordName && recordName"
						class="ui-vue-audioplayer-record-name"
						data-testid="ui-audioplayer-record-name"
					>{{ recordName }}</div>
				</div>
			</div>
			<audio v-if="src" :src="src" class="ui-vue-audioplayer-source" ref="source" :preload="preload"
				@abort="audioEventRouter('abort', $event)"
				@error="audioEventRouter('error', $event)"
				@suspend="audioEventRouter('suspend', $event)"
				@canplay="audioEventRouter('canplay', $event)"
				@canplaythrough="audioEventRouter('canplaythrough', $event)"
				@durationchange="audioEventRouter('durationchange', $event)"
				@loadeddata="audioEventRouter('loadeddata', $event)"
				@loadedmetadata="audioEventRouter('loadedmetadata', $event)"
				@timeupdate="audioEventRouter('timeupdate', $event)"
				@play="audioEventRouter('play', $event)"
				@playing="audioEventRouter('playing', $event)"
				@pause="audioEventRouter('pause', $event)"
			></audio>
			<div v-if="showRightControls()" class="ui-vue-audioplayer-right-controls">
				<button
					v-if="showPlaybackRate"
					type="button"
					@click="showPlaybackRateMenu"
					ref="playbackRateButtonContainer"
					class="ui-vue-audioplayer-playback-speed-menu-container"
					:aria-label="playbackRateButtonAriaLabel"
					aria-haspopup="menu"
					:aria-expanded="isPlaybackRateMenuShown"
					:aria-controls="playbackRateMenuId"
					data-testid="ui-audioplayer-playback-rate"
				>
					<span :class="playbackRateIconClassname"></span>
					<span class="ui-vue-audioplayer-visually-hidden">
						{{ getPlaybackRateOptionText(playbackRate) }}
					</span>
				</button>
				<div
					v-if="showAction()"
					class="ui-vue-audioplayer-additional-action"
					data-testid="ui-audioplayer-additional-action"
				>
					<slot v-if="hasGenericAdditionalAction()" name="additional-action">
						<component
							:is="additionalActionComponent"
							v-bind="additionalActionProps"
							v-on="additionalActionEvents"
						/>
					</slot>
					<TranscriptionButton
						v-else
						ref="transcriptionButton"
						:transcriptionState="effectiveTranscriptionState"
						@click="emitTranscript"
					/>
				</div>
				<button
					v-if="showCloseButton"
					type="button"
					class="ui-vue-audioplayer-close-button"
					:aria-label="closeButtonAriaLabel"
					data-testid="ui-audioplayer-close"
					@click="emitClose"
				>
					<span class="ui-icon-set --cross-l"></span>
				</button>
			</div>
		</div>
	`
});
