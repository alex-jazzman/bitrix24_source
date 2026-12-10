import { Button as UiButton } from 'ui.vue3.components.button';
import { ButtonSize, AirButtonStyle } from 'ui.buttons';

// @vue/component
export const AbortButton = {
	name: 'AbortButton',
	components: {
		UiButton,
	},
	props: {
		editor: {
			type: Object,
			required: true,
		},
	},
	setup(): Object
	{
		return {
			buttonStyle: AirButtonStyle,
			buttonSize: ButtonSize,
		};
	},
	computed: {
		buttonText(): string
		{
			return this.$bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_FRAME_BLOCK_BUTTON_ABORT');
		},
	},
	methods: {
		onAbort(): void
		{
			this.editor.onAbort();
		},
	},
	template: `
		<UiButton
			:text="buttonText"
			:style="buttonStyle.OUTLINE"
			:size="buttonSize.SMALL"
			@click="onAbort"
		/>
	`,
};
