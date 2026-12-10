/**
 * @module vibecode/catalog/src/app-creation
 */
jn.define('vibecode/catalog/src/app-creation', (require, exports, module) => {
	const { inAppUrl } = require('in-app-url');
	const { Type } = require('type');
	const { VIBECODE_FALLBACK_CREATE_URL } = require('vibecode/catalog/src/const');
	const { normalizeAbsoluteUrl } = require('vibecode/catalog/src/utils');

	/**
	 * Without settings from the server creation stays available through the external link, as before
	 * the settings existed; only an explicit `available: false` of the server hides it.
	 *
	 * @param {?object} settings the settings of vibecodeconnector.app-creation as extension.php sends them
	 * @return {VibeCodeCatalogAppCreationSettings}
	 */
	function normalizeAppCreationSettings(settings)
	{
		if (!Type.isPlainObject(settings))
		{
			return {
				available: true,
				createInIframe: false,
				vibecodeUrl: '',
				fallbackUrl: VIBECODE_FALLBACK_CREATE_URL,
			};
		}

		return {
			available: settings.available === true,
			createInIframe: settings.createInIframe === true,
			vibecodeUrl: Type.isStringFilled(settings.vibecodeUrl) ? settings.vibecodeUrl : '',
			fallbackUrl: Type.isStringFilled(settings.fallbackUrl) ? settings.fallbackUrl : VIBECODE_FALLBACK_CREATE_URL,
		};
	}

	/**
	 * @return {VibeCodeCatalogAppCreationSettings} delivered by extension.php of this extension
	 */
	function readAppCreationSettings()
	{
		const data = typeof jnExtensionData === 'object' ? jnExtensionData.get('vibecode/catalog') : null;

		return normalizeAppCreationSettings(data?.appCreation);
	}

	/**
	 * Native creation uses the external flow until the embedded page supports its WebView origin.
	 */
	class VibeCodeCatalogAppCreation
	{
		/**
		 * @param {object} params
		 * @param {function(): string} params.getTitle
		 * @param {function(): VibeCodeCatalogAppCreationSettings} [params.getSettings]
		 */
		constructor({ getTitle, getSettings = readAppCreationSettings })
		{
			this.getTitle = getTitle;
			this.getSettings = getSettings;
		}

		isAvailable()
		{
			return this.getSettings().available;
		}

		/**
		 * @return {Promise<void>}
		 */
		async create()
		{
			const settings = this.getSettings();
			if (!settings.available)
			{
				return;
			}

			this.openExternal(settings.fallbackUrl);
		}

		openExternal(url)
		{
			const normalizedUrl = normalizeAbsoluteUrl(url);
			if (normalizedUrl)
			{
				inAppUrl.open(normalizedUrl, { title: this.getTitle() });
			}
		}
	}

	module.exports = { VibeCodeCatalogAppCreation, normalizeAppCreationSettings, readAppCreationSettings };
});
