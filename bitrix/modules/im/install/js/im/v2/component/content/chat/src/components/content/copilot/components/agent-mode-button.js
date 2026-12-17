import { Analytics } from 'im.v2.lib.analytics';
import { Button as UiButton, ButtonSize, AirButtonStyle } from 'ui.vue3.components.button';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';

import '../css/agent-mode-button.css';

// @vue/component
export const AgentModeButton = {
	name: 'AgentModeButton',
	components: { UiButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		// prototype: while the dictation runs the button shrinks to its glyph - the caption moves into
		// the tooltip of a collapsed air button - and goes out of reach with the rest of the row
		isLocked: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		ButtonSize: () => ButtonSize,
		isActive(): boolean
		{
			return this.$store.getters['copilot/chats/isAgentModeEnabled'](this.dialogId);
		},
		buttonStyle(): string
		{
			// the air counterpart of the `OutlineNoAccent` the chips of the row take while the
			// dictation runs: the same shape, the content a step quieter
			if (this.isLocked)
			{
				return AirButtonStyle.PLAIN_NO_ACCENT;
			}

			return this.isActive ? AirButtonStyle.PLAIN_ACCENT : AirButtonStyle.PLAIN;
		},
	},
	methods: {
		toggleAgentMode()
		{
			if (this.isLocked)
			{
				return;
			}

			this.$store.dispatch('copilot/chats/toggleAgentMode', this.dialogId);
			Analytics.getInstance().copilot.onChangeAgentMode(this.dialogId);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-copilot-agent-mode-button__container">
			<UiButton
				:text="loc('IM_CONTENT_COPILOT_AGENT_MODE_BUTTON')"
				:leftIcon="OutlineIcons.LIST_AI_2"
				:size="ButtonSize.SMALL"
				:style="buttonStyle"
				:collapsed="isLocked"
				@click="toggleAgentMode"
			/>
		</div>
	`,
};
