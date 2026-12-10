/**
 * @module tasks/in-app-url/routes/src/open-route-component
 */
jn.define('tasks/in-app-url/routes/src/open-route-component', (require, exports, module) => {
	/**
	 * Opens a JS component behind a matched route.
	 *
	 * @param {OpenRouteComponentParams} options
	 */
	function openRouteComponent({ componentCode, rootWidget, context, params = {} })
	{
		const scriptPath = resolveScriptPath(componentCode);
		const presentation = context?.presentation;

		PageManager.openComponent('JSStackComponent', {
			componentCode,
			scriptPath,
			canOpenInDefault: context?.canOpenInDefault ?? Boolean(context?.deeplink),
			params,
			rootWidget: {
				...rootWidget,
				settings: {
					...rootWidget.settings,
					...(presentation?.isModal?.() ? presentation.getModalSettings() : {}),
				},
			},
		});
	}

	/**
	 * Mirrors the resolution used by the shared widget opener: a component missing from
	 * availableComponents still gets the conventional path instead of an undefined one.
	 *
	 * @param {string} componentCode
	 * @return {string}
	 */
	function resolveScriptPath(componentCode)
	{
		// eslint-disable-next-line no-undef
		const component = availableComponents[componentCode];
		if (component?.publicUrl)
		{
			return component.publicUrl;
		}

		console.error(`tasks/in-app-url: component ${componentCode} has no publicUrl`);

		return `/mobileapp/jn/${componentCode}/?version=${component?.version ?? '1.0'}`;
	}

	module.exports = { openRouteComponent };
});
