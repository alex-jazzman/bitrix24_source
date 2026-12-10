import { Outline } from 'ui.icon-set.api.core';
import { Dom, Loc } from 'main.core';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

export const TranscriptionState = {
	empty: 'empty',
	pending: 'pending',
	success: 'success',
	failed: 'failed',
};

// @vue/component
export const TranscriptionButton = {
	name: 'UiAudioPlayerTranscriptionButton',
	components: {
		UiButton,
	},
	props: {
		transcriptionState: {
			type: String,
			default: TranscriptionState.empty,
			validator: (value) => Object.values(TranscriptionState).includes(value),
		},
	},
	emits: ['click'],

	setup()
	{
		return {
			ButtonSize,
			Outline,
		};
	},

	computed: {
		isPending()
		{
			return this.transcriptionState === TranscriptionState.pending;
		},

		isDisabled()
		{
			return this.isPending || this.transcriptionState === TranscriptionState.failed;
		},

		buttonStyle()
		{
			if (this.transcriptionState === TranscriptionState.empty || this.isPending)
			{
				return AirButtonStyle.FILLED_BITRIX_GPT;
			}

			if (this.transcriptionState === TranscriptionState.failed)
			{
				return AirButtonStyle.FILLED_ALERT;
			}

			return AirButtonStyle.OUTLINE_ACCENT_2;
		},

		buttonAccessibleName()
		{
			const messageByState = {
				[TranscriptionState.empty]: 'UI_AUDIOPLAYER_TRANSCRIPTION_CREATE_ARIA',
				[TranscriptionState.pending]: 'UI_AUDIOPLAYER_TRANSCRIPTION_PENDING_ARIA',
				[TranscriptionState.success]: 'UI_AUDIOPLAYER_TRANSCRIPTION_OPEN_ARIA',
				[TranscriptionState.failed]: 'UI_AUDIOPLAYER_TRANSCRIPTION_FAILED_ARIA',
			};

			return Loc.getMessage(messageByState[this.transcriptionState]);
		},
	},
	watch: {
		buttonAccessibleName()
		{
			this.updateAccessibleName();
		},
		buttonStyle()
		{
			this.updateButtonStyle();
		},
	},
	mounted()
	{
		this.updateAccessibleName();
		this.updateButtonStyle();
	},

	methods: {
		updateAccessibleName()
		{
			Dom.attr(this.$refs.button?.button?.getContainer(), 'aria-label', this.buttonAccessibleName);
		},
		updateButtonStyle()
		{
			this.$refs.button?.button?.setStyle(this.buttonStyle);
		},

		handleClick()
		{
			if (!this.isDisabled)
			{
				this.$emit('click');
			}
		},
	},

	// Language=Vue3
	template: `
		<UiButton
			ref="button"
			class="ui-vue-audioplayer-transcription-button"
			:dataset="{ testid: 'ui-audioplayer-transcription' }"
			:text="buttonAccessibleName"
			:leftIcon="Outline.TRANSCRIPTION"
			:size="ButtonSize.MEDIUM"
			:disabled="isDisabled"
			:loading="isPending"
			collapsed
			@click="handleClick"
		/>
	`,
};
