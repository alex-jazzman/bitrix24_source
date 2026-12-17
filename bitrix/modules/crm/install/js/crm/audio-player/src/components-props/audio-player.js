import { EventEmitter } from 'main.core.events';
import { Text } from 'main.core';
import {
	computed,
	getCurrentInstance,
	ref,
	type BitrixVueComponentProps,
	watch,
} from 'ui.vue3';
import { TranscriptionState } from 'ui.vue3.components.audioplayer';

import { PositionPlayback } from '../lib/position-playback.js';

const defaultPlaybackRateValues = [0.5, 0.7, 1, 1.2, 1.5, 1.7, 2];

type TranscriptionEventData = {
	initiator: number | string,
	action: 'transcribe' | 'open',
};

function isPropProvided(instance: Object, propName: string): boolean
{
	const vnodeProps = instance.vnode.props ?? {};
	const kebabCasePropName = Text.toKebabCase(propName);

	return Object.prototype.hasOwnProperty.call(vnodeProps, propName)
		|| Object.prototype.hasOwnProperty.call(vnodeProps, kebabCasePropName);
}

// @vue/component
export const AudioPlayerProps: BitrixVueComponentProps = {
	props: {
		playbackRateValues: {
			type: Array,
			default: () => defaultPlaybackRateValues,
		},
		isShowPlaybackRateMenu: {
			type: Boolean,
			default: true,
		},
		mini: {
			type: Boolean,
			default: false,
		},
		transcriptionState: {
			type: [String, null],
			default: null,
		},
	},
	setup(props): Object
	{
		const instance = getCurrentInstance();
		const currentTranscriptionState = ref(null);
		const isFullPlayer = computed(() => !props.mini);
		const option = (propName: string, fallback: Function) => {
			return computed(() => {
				const propValue = props[propName];

				return isPropProvided(instance, propName) ? propValue : fallback();
			});
		};
		const showAdditionalAction = option(
			'showAdditionalAction',
			() => isFullPlayer.value && currentTranscriptionState.value !== null,
		);

		watch(
			() => props.transcriptionState,
			(value) => {
				currentTranscriptionState.value = value;
			},
			{ immediate: true },
		);

		return {
			currentTranscriptionState,
			isRoutingAudioEvent: ref(false),
			showSeekBar: option('showSeekBar', () => isFullPlayer.value),
			showPlaybackRate: option('showPlaybackRate', () => isFullPlayer.value),
			showRecordName: option('showRecordName', () => isFullPlayer.value),
			showAdditionalAction,
			showTranscriptionButton: option('showTranscriptionButton', () => showAdditionalAction.value),
			showCurrentTimeBeforeStart: option('showCurrentTimeBeforeStart', () => isFullPlayer.value),
		};
	},
	computed: {
		effectiveTranscriptionState(): ?string
		{
			return this.currentTranscriptionState;
		},
	},
	watch: {
		src: {
			flush: 'sync',
			handler(): void
			{
				this.pause();
				this.loaded = false;
				this.timeCurrent = 0;
				this.timeTotal = 0;
				this.setProgress(0);
			},
		},
		id: {
			flush: 'sync',
			handler(value): void
			{
				this.pause();
				this.parentWatchId(value);
			},
		},
	},
	created(): void
	{
		this.parentCreated();
		this.positionPlayback = new PositionPlayback({
			onPosition: (source) => {
				this.timeCurrent = source.currentTime;
				this.timeTotal = source.duration;
				const progress = Number.isFinite(source.duration) && source.duration > 0
					? 100 * source.currentTime / source.duration
					: 0
				;
				this.setProgress(progress);
			},
			onFinish: (played) => {
				this.loading = false;
				if (!played && this.source()?.paused && this.state !== this.State.stop)
				{
					this.state = this.State.pause;
				}
			},
		});
	},
	beforeUnmount(): void
	{
		this.pause();
		this.parentBeforeUnmount();
	},
	methods: {
		playFrom(seconds: number): Promise<boolean>
		{
			this.playAfterLoad = false;
			this.positionPlayback.cancel();
			this.loadFile(false);
			this.loading = true;

			return this.positionPlayback.playFrom(this.source(), seconds);
		},

		pause(): void
		{
			this.playAfterLoad = false;
			this.positionPlayback?.cancel();
			this.source()?.pause();
		},

		stop(): void
		{
			this.state = this.State.stop;
			this.pause();
		},

		isTranscriptionButtonActive(): boolean
		{
			return this.showBuiltinTranscription()
				&& Boolean(this.$refs.transcriptionButton)
				&& [TranscriptionState.empty, TranscriptionState.success].includes(this.currentTranscriptionState);
		},

		emitTranscript(): void
		{
			if (!this.isTranscriptionButtonActive())
			{
				return;
			}

			const data = this.getTranscriptionEventData();
			this.parentEmitTranscript();
			this.emitTranscriptionEvent(data);
		},

		onTranscriptionButtonClick(): void
		{
			if (!this.isTranscriptionButtonActive())
			{
				return;
			}

			this.emitTranscriptionEvent(this.getTranscriptionEventData());
		},

		getTranscriptionEventData(): TranscriptionEventData
		{
			return {
				initiator: this.id,
				action: this.currentTranscriptionState === TranscriptionState.empty ? 'transcribe' : 'open',
			};
		},

		emitTranscriptionEvent(data: TranscriptionEventData): void
		{
			this.$Bitrix.eventEmitter.emit('crm:audioplayer:transcript', data);
			EventEmitter.emit('crm:audioplayer:transcript', data);
		},

		audioEventRouter(eventName: String, event): void
		{
			if (this.isRoutingAudioEvent)
			{
				this.parentAudioEventRouter(eventName, event);

				return;
			}

			this.isRoutingAudioEvent = true;
			try
			{
				this.audioEventRouterWrapper(eventName, event);
			}
			finally
			{
				this.isRoutingAudioEvent = false;
			}
		},

		audioEventRouterWrapper(eventName: String, event): void
		{
			this.parentAudioEventRouter(eventName, event);
		},

		getTranscriptionState(): String
		{
			return this.currentTranscriptionState;
		},

		setTranscriptionState(state: String): void
		{
			this.currentTranscriptionState = state;
		},
	},
};
