jn.define('qrauth/src/camera-access-denied-box', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { H3 } = require('ui-system/typography/heading');
	const { Text4 } = require('ui-system/typography');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Indent } = require('tokens');
	const { withCurrentDomain } = require('utils/url');

	const pathToAssets = `/bitrix/mobileapp/mobile/extensions/bitrix/qrauth/images/${AppTheme.id}`;

	class CameraAccessDeniedBox extends LayoutComponent
	{
		render()
		{
			return Box(
				{
					footer: this.renderBoxFooter(),
					safeArea: { bottom: true },
				},
				View(
					{
						style: {
							paddingTop: 59,
							paddingHorizontal: Indent.XL4.toNumber(),
						}
					},
					this.renderImage(),
					this.renderDescription(),
				),
			);
		}

		renderImage()
		{
			return Image({
				style: {
					width: 128,
					height: 128,
					alignSelf: 'center',
				},
				resizeMode: 'contain',
				uri: withCurrentDomain(`${pathToAssets}/camera-access-denied.webp`),
			});
		}

		renderDescription()
		{
			return View(
				{
					style: {
						flexDirection: 'column',
						alignItems: 'center',
					}
				},
				H3({
					style: {
						marginTop: Indent.XL3.toNumber(),
					},
					text: Loc.getMessage('QR_CAMERA_ACCESS_DENIED_BOX_TITLE'),
				}),
				Text4({
					style: {
						textAlign: 'center',
						marginTop: Indent.L.toNumber(),
					},
					text: Loc.getMessage('QR_CAMERA_ACCESS_DENIED_BOX_DESCRIPTION'),
				}),
			)
		}

		renderBoxFooter()
		{
			return BoxFooter(
				{
				},
				View(
					{
						style: {
							flexDirection: 'column',
							alignItems: 'center',
						},
					},
					this.renderOpenSettingsButton(),
					this.renderCloseWidgetButton(),
				),
			);
		}

		renderOpenSettingsButton()
		{
			return Button({
				style: {
					marginBottom: Indent.M.toNumber(),
				},
				design: ButtonDesign.FILLED,
				size: ButtonSize.L,
				stretched: true,
				text: Loc.getMessage('QR_CAMERA_ACCESS_DENIED_BOX_OPEN_SETTINGS_BUTTON'),
				onClick: () => {
					Application.openSettings();
				},
			});
		}

		renderCloseWidgetButton()
		{
			return Button({
				design: ButtonDesign.PLAN_ACCENT,
				size: ButtonSize.L,
				text: Loc.getMessage('QR_CAMERA_ACCESS_DENIED_BOX_CLOSE_WIDGET_BUTTON'),
				onClick: () => this.props.parentWidget.close(),
			});
		}
	}

	module.exports = {
		CameraAccessDeniedBox,
	};
});