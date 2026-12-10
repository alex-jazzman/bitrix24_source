import { TextSm } from 'ui.system.typography.vue';

import './css/volume-slider.css';

const MIN_VOLUME = 0;
const MAX_VOLUME = 100;
const VOLUME_STEP = 5;

const KeyStep = {
	ArrowRight: VOLUME_STEP,
	ArrowUp: VOLUME_STEP,
	ArrowLeft: -VOLUME_STEP,
	ArrowDown: -VOLUME_STEP,
};

const KeyValue = {
	Home: MIN_VOLUME,
	End: MAX_VOLUME,
};

// @vue/component
export const VolumeSlider = {
	name: 'VolumeSlider',
	components: { TextSm },
	props:
	{
		name: {
			type: String,
			required: true,
		},
		value: {
			type: Number,
			required: true,
		},
		label: {
			type: String,
			required: false,
			default: '',
		},
	},
	emits: ['change'],
	computed:
	{
		minVolume: () => MIN_VOLUME,
		maxVolume: () => MAX_VOLUME,
		volumeStep: () => VOLUME_STEP,
		currentValue(): number
		{
			return this.clampVolume(this.value);
		},
		valueText(): string
		{
			return `${this.currentValue}%`;
		},
		testId(): string
		{
			return `im-settings-volume-slider-${this.name}`;
		},
	},
	methods:
	{
		onInput(event: Event & { target: HTMLInputElement }): void
		{
			this.emitChange(Number(event.target.value));
			// The hand has already moved the element, so a change the parent does not apply leaves
			// the handle where the hand left it: an unchanged prop gives Vue nothing to patch.
			void this.$nextTick(() => this.restoreControl());
		},
		// The arrows are handled here instead of natively: the emitted value stays the single
		// source of the change, so the level never moves without the change reaching the server.
		onKeydown(event: KeyboardEvent): void
		{
			const nextValue = this.getValueForKey(event.key);
			if (nextValue === null)
			{
				return;
			}

			event.preventDefault();
			this.emitChange(nextValue);
		},
		getValueForKey(key: string): number | null
		{
			if (Object.hasOwn(KeyStep, key))
			{
				return this.currentValue + KeyStep[key];
			}

			return Object.hasOwn(KeyValue, key) ? KeyValue[key] : null;
		},
		emitChange(value: number): void
		{
			const nextValue = this.clampVolume(value);
			if (nextValue === this.currentValue)
			{
				return;
			}

			this.$emit('change', nextValue);
		},
		restoreControl(): void
		{
			const control: ?HTMLInputElement = this.$refs.control;
			if (control && Number(control.value) !== this.currentValue)
			{
				control.value = String(this.currentValue);
			}
		},
		clampVolume(value: number): number
		{
			if (!Number.isFinite(value))
			{
				return MIN_VOLUME;
			}

			return Math.min(Math.max(Math.round(value), MIN_VOLUME), MAX_VOLUME);
		},
	},
	template: `
		<div class="bx-im-settings-volume-slider__container">
			<div v-if="label" class="bx-im-settings-volume-slider__label">
				<TextSm>{{ label }}</TextSm>
			</div>
			<input
				ref="control"
				type="range"
				class="bx-im-settings-volume-slider__control"
				:min="minVolume"
				:max="maxVolume"
				:step="volumeStep"
				:value="currentValue"
				:aria-label="label"
				:aria-valuetext="valueText"
				:data-testid="testId"
				@input="onInput"
				@keydown="onKeydown"
			>
			<TextSm class="bx-im-settings-volume-slider__value">{{ valueText }}</TextSm>
		</div>
	`,
};
