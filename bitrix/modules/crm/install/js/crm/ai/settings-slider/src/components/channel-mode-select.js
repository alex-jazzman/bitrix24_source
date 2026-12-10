import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { TextXs } from 'ui.system.typography.vue';

import { buildChannelModeOptions, DISABLED_MODE_CODE, getSelectedChannelModeOption } from '../store/helpers';

const MODE_SECTION_CODE = 'modes';

let fieldCounter = 0;

/*
	The field is a button that opens the mode menu; the DS input under it is a picture of the field. The button takes
	the pointer, the focus and the keys: a click on any part of the field (its label included) opens the menu once,
	and the input is neither a second Tab stop nor a second node for AT.
*/
// @vue/component
export const ChannelModeSelect = {
	name: 'ChannelModeSelect',
	components: {
		BInput,
		BMenu,
		TextXs,
	},
	emits: ['change'],
	props: {
		channel: {
			type: Object,
			required: true,
		},
		scenarioCode: {
			type: String,
			default: '',
		},
		// The row is not ready: the field shows the selection but does not change it.
		locked: {
			type: Boolean,
			default: false,
		},
		// The id of the text that tells why the field is locked.
		describedBy: {
			type: String,
			default: '',
		},
	},
	data()
	{
		fieldCounter += 1;

		return {
			isMenuShown: false,
			fieldId: `crm-ai-settings-slider-channel-${fieldCounter}`,
		};
	},
	computed: {
		isUnavailable(): boolean
		{
			return this.locked || this.channel.isBlocked === true;
		},

		fieldSize(): string
		{
			return InputSize.Md;
		},

		fieldDesign(): string
		{
			return this.isUnavailable ? InputDesign.Disabled : InputDesign.Grey;
		},

		// A call field the transcription locks in a ready row: nothing else on the screen tells why (§ 3.5).
		hasCaption(): boolean
		{
			return this.channel.isBlocked === true && !this.locked;
		},

		captionId(): string
		{
			return `crm-ai-settings-slider-caption-${this.scenarioCode}-${this.channel.code}`;
		},

		descriptionId(): ?string
		{
			if (this.hasCaption)
			{
				return this.captionId;
			}

			return this.describedBy || null;
		},

		labelId(): string
		{
			return `${this.fieldId}-label`;
		},

		valueId(): string
		{
			return `${this.fieldId}-value`;
		},

		options(): Array
		{
			return buildChannelModeOptions(this.channel, this.getMessage.bind(this));
		},

		selectedOption(): Object
		{
			return getSelectedChannelModeOption(this.channel, this.getMessage.bind(this));
		},

		menuOptions(): Object
		{
			return {
				// The menu gives the focus back to its trigger, so the trigger is the button, not the input.
				bindElement: this.$el,
				sections: [{ code: MODE_SECTION_CODE }],
				items: this.options.map((option) => ({
					id: option.code,
					title: option.title,
					sectionCode: option.code === DISABLED_MODE_CODE ? undefined : MODE_SECTION_CODE,
					isSelected: option.code === this.selectedOption.code,
					onClick: () => this.selectOption(option),
				})),
				closeOnItemClick: true,
			};
		},
	},
	mounted(): void
	{
		// BInput has no props for these: the button is named by the label and the value of the input, and the input
		// leaves the tab order to the button. Both nodes stay for the life of the field.
		const field = this.$refs.field.$el;
		field.querySelector('.ui-system-input-label')?.setAttribute('id', this.labelId);

		const input = field.querySelector('.ui-system-input-value');
		input?.setAttribute('id', this.valueId);
		input?.setAttribute('tabindex', '-1');
	},
	methods: {
		getMessage(messageKey, replacements = {}): string
		{
			return this.$Bitrix.Loc.getMessage(messageKey, replacements);
		},

		toggleMenu(): void
		{
			if (this.isUnavailable)
			{
				return;
			}

			this.isMenuShown = !this.isMenuShown;
		},

		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			// Space would scroll the content under the field.
			event.preventDefault();
			if (!this.isUnavailable)
			{
				this.isMenuShown = true;
			}
		},

		selectOption(option): void
		{
			this.$emit('change', {
				channelCode: this.channel.code,
				option,
			});
		},

		closeMenu(): void
		{
			this.isMenuShown = false;
		},
	},
	/*
		aria-expanded is "false" for good: the DS menu sets "true" on its trigger while it is open and puts the value
		it found back when it is destroyed, after the closing animation. A bound value would be "true" by then.
	*/
	// language=Vue
	template: `
		<div
			class="crm-ai-settings-slider__channel"
			role="button"
			:tabindex="isUnavailable ? -1 : 0"
			aria-haspopup="menu"
			aria-expanded="false"
			:aria-disabled="isUnavailable ? 'true' : null"
			:aria-labelledby="labelId + ' ' + valueId"
			:aria-describedby="descriptionId"
			@click="toggleMenu"
			@keydown="handleKeydown"
		>
			<BInput
				ref="field"
				:model-value="selectedOption.title"
				:label="channel.title"
				:size="fieldSize"
				:design="fieldDesign"
				:active="isMenuShown"
				aria-hidden="true"
				dropdown
				clickable
			/>
			<TextXs
				v-if="hasCaption"
				:id="captionId"
				tag="div"
				class="crm-ai-settings-slider__channel-caption"
			>{{ getMessage('CRM_AI_AUTOMATION_SLIDER_REASON_TRANSCRIPTION_DISABLED_MSGVER_1') }}</TextXs>
			<BMenu
				v-if="isMenuShown"
				:options="menuOptions"
				@close="closeMenu"
			/>
		</div>
	`,
};
