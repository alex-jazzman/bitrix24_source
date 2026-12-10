import { Loc } from 'main.core';
import { Button as UiButton, AirButtonStyle } from 'ui.vue3.components.button';
import { Outline } from 'ui.icon-set.api.core';
import { useKeyboardShortcuts } from 'bizprocdesigner.block-diagram';

import { TEMPLATE_LIST_URL, pageNavigation } from '../../../../shared/utils/url';
import { EDITOR_ACTION_ID } from '../../../hotkeys';

// @vue/component
export const LogoBackBtn = {
	name: 'LogoBackBtn',
	components: {
		UiButton,
	},
	props: {
		backUrl: {
			type: String,
			default: TEMPLATE_LIST_URL,
		},
	},
	setup(props): Object
	{
		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.BACK_TO_TEMPLATE_LIST,
				// The button underneath is a plain link, so the shortcut takes the same one path: a
				// navigation, with none of the guards a button with a handler of its own would run.
				handler: () => {
					pageNavigation.assign(props.backUrl);
				},
			},
		]);

		return {
			AirButtonStyle,
			Outline,
		};
	},
	mounted(): void
	{
		// UiButton builds its link imperatively, so an attribute bound in the template never reaches it,
		// and the icon-only link has no text to be named by.
		this.$refs.button?.button?.setProps({
			'aria-label': Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_BACK_BUTTON_ARIA_LABEL'),
		});
	},
	template: `
		<UiButton
			:leftIcon="Outline.HOME"
			:style="AirButtonStyle.PLAIN"
			:link="backUrl"
			ref="button"
		/>
	`,
};
