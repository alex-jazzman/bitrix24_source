import { Dom, Runtime, Type } from 'main.core';

const PLACEHOLDER_SELECTOR = '[data-role="bp-air-alert"]';
const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';

/**
 * Shows the errors of the list in the Air view: the server leaves a placeholder with the text of the error, the
 * alert of ui is drawn in it once.
 */
export function mountAirAlerts(root: HTMLElement): Promise<void>
{
	const placeholders = [...root.querySelectorAll(`${PLACEHOLDER_SELECTOR}:not([${MOUNTED_ATTRIBUTE}])`)];
	const mounts: Array<[HTMLElement, string]> = [];
	for (const placeholder of placeholders)
	{
		Dom.attr(placeholder, MOUNTED_ATTRIBUTE, 'Y');

		const message = placeholder.dataset.message ?? '';
		if (Type.isStringFilled(message.trim()))
		{
			mounts.push([placeholder, message]);
		}
	}

	if (mounts.length === 0)
	{
		return Promise.resolve();
	}

	return Runtime.loadExtension('ui.system.alert').then(({ Alert, AlertDesign }) => {
		for (const [placeholder, message] of mounts)
		{
			// a string is put into the alert as a text: the server gives the error without its tags
			const alert = new Alert({
				design: AlertDesign.tintedAlert,
				content: message,
			});

			Dom.append(alert.render(), placeholder);
		}
	});
}
