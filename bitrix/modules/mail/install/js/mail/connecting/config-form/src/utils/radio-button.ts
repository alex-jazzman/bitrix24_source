import { Runtime } from 'main.core';
import { type Component } from 'ui.vue3';

type RadioButtonExports = typeof import('ui.system.radiobutton');

/**
 * Only the avatar source switch needs the radio button, and only when the portal allows importing
 * the account picture. Keeping it out of the static imports keeps it out of the extension dependencies,
 * so the form opens on a portal whose ui module predates the extension.
 *
 * The parent extension is what creates the BX.UI.System.RadioButton namespace and re-exports the Vue
 * component from it: ui.system.radiobutton.vue does not name the parent in its own rel.
 */
export function loadRadioButton(): Promise<Component>
{
	return (Runtime.loadExtension('ui.system.radiobutton') as unknown as Promise<RadioButtonExports>)
		.then((exports: RadioButtonExports): Component => {
			const component = exports?.Vue?.RadioButton;
			if (!component)
			{
				throw new Error('ui.system.radiobutton has no Vue component');
			}

			return component;
		})
	;
}
