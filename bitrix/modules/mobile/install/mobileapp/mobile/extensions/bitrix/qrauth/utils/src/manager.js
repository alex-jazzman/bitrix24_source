/**
 * @module qrauth/utils/src/manager
 */
jn.define('qrauth/utils/src/manager', (require, exports, module) => {
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { getMediumHeight } = require('utils/page-manager');
	const { WidgetOpener } = require('widget-opener');

	const COMPONENT_NAME = 'qrcodeauth';
	const COMPONENT_VERSION = '1';

	/**
	 * @param {QRCodeAuthProps} params
	 * @returns {Promise<void>}
	 */
	async function openManager(params = {})
	{
		const { title, layout, external, ...restParams } = params;
		const parentLayout = layout && layout !== PageManager ? layout : null;

		let pageManagerHeight = 600;
		if (!external)
		{
			const { QRCodeAuthComponent } = await requireLazy('qrauth') || {};

			pageManagerHeight = QRCodeAuthComponent.getContentHeight(restParams);

			if (parentLayout)
			{
				return QRCodeAuthComponent?.open?.(parentLayout, { ...restParams, title });
			}
		}

		return new WidgetOpener()
			.setParentWidget(parentLayout)
			.setComponentName(COMPONENT_NAME, {
				version: COMPONENT_VERSION,
				componentParams: {
					external,
					...restParams,
				},
			})
			.setCanOpenInDefault()
			.setWidgetSettings({
				titleParams: {
					text: title || Loc.getMessage('LOGIN_ON_DESKTOP_DEFAULT_TITLE_MSGVER_3'),
					type: 'dialog',
				},
				backdrop: {
					bounceEnable: true,
					mediumPositionHeight: getMediumHeight({ height: pageManagerHeight }),
				},
			})
			.open();
	}

	module.exports = { openManager };
});
