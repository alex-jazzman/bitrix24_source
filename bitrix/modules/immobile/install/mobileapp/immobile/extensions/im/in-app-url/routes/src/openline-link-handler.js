/**
 * @module im/in-app-url/routes/src/openline-link-handler
 */
jn.define('im/in-app-url/routes/src/openline-link-handler', (require, exports, module) => {
	const { Type } = require('type');
	const { Haptics } = require('haptics');
	const { NotifyManager } = require('notify-manager');
	const { DialogOpener } = require('im/messenger/api/dialog-opener');

	const OPENLINES_PREFIX = 'imol|';

	/**
	 * Opens the chat of an openline by an IM_DIALOG or IM_HISTORY link, and the link itself
	 * in the browser when the chat cannot be opened.
	 */
	class OpenlineLinkHandler
	{
		/**
		 * @param {{
		 * 	openLine?: (target: { userCode: string } | { sessionId: number }) => Promise<void>,
		 * 	openUrl?: (url: string) => void,
		 * 	showLoading?: () => Promise<void>,
		 * 	hideLoading?: () => void,
		 * 	notifyFailure?: () => void,
		 * }} [dependencies]
		 */
		constructor({
			openLine = (target) => DialogOpener.openLine(target),
			openUrl = (url) => Application.openUrl(url),
			showLoading = () => NotifyManager.showLoadingIndicator(),
			hideLoading = () => NotifyManager.hideLoadingIndicatorWithoutFallback(),
			notifyFailure = () => Haptics.notifyFailure(),
		} = {})
		{
			this.openLine = openLine;
			this.openUrl = openUrl;
			this.showLoading = showLoading;
			this.hideLoading = hideLoading;
			this.notifyFailure = notifyFailure;
		}

		/**
		 * A history link addresses a session only. The value must be decoded already:
		 * query params come decoded, a path param goes through {@link decodePathValue}.
		 *
		 * @param {string} value
		 * @param {{ historyOnly?: boolean }} [options]
		 * @return {{ sessionId: number } | { userCode: string } | null}
		 */
		static parse(value, { historyOnly = false } = {})
		{
			if (!Type.isStringFilled(value))
			{
				return null;
			}

			if (!value.startsWith(OPENLINES_PREFIX))
			{
				return null;
			}

			const target = value.slice(OPENLINES_PREFIX.length);
			if (/^\d+$/.test(target) && Number(target) > 0)
			{
				return { sessionId: Number(target) };
			}

			if (!Type.isStringFilled(target) || historyOnly)
			{
				return null;
			}

			return { userCode: target };
		}

		/**
		 * @param {string} value
		 * @return {boolean}
		 */
		static isOpenlineValue(value)
		{
			return OpenlineLinkHandler.parse(value) !== null;
		}

		/**
		 * @param {{ userCode: string } | { sessionId: number }} target
		 * @param {string} fallbackUrl
		 * @return {Promise<void>}
		 */
		async open(target, fallbackUrl)
		{
			await this.showLoading();

			try
			{
				await this.openLine(target);
			}
			catch (error)
			{
				console.error('OpenlineLinkHandler.open error', error);

				this.notifyFailure();

				if (Type.isStringFilled(fallbackUrl))
				{
					this.openUrl(fallbackUrl);
				}
			}
			finally
			{
				this.hideLoading();
			}
		}

		/**
		 * A route path param comes raw, unlike the query params.
		 *
		 * @param {string} value
		 * @return {string}
		 */
		static decodePathValue(value)
		{
			try
			{
				return decodeURIComponent(value);
			}
			catch
			{
				return value;
			}
		}
	}

	module.exports = { OpenlineLinkHandler };
});
