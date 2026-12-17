/**
 * @module qrauth/src/scanner
 */
jn.define('qrauth/src/scanner', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { Notify } = require('notify');
	const { authorizeByUrl } = require('qrauth/utils');
	const { AnalyticsEvent } = require('analytics');
	const { Indent } = require('tokens');
	const { Button, ButtonSize, ButtonDesign } = require('ui-system/form/buttons/button');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { withCurrentDomain } = require('utils/url');
	const { Text1 } = require('ui-system/typography/text');
	const { Link1 } = require('ui-system/blocks/link');

	const pathToAssets = `/bitrix/mobileapp/mobile/extensions/bitrix/qrauth/images`;

	/**
	 * @extends {LayoutComponent<QRCodeScannerProps, QRCodeScannerState>}
	 */
	class QRCodeScannerComponent extends LayoutComponent
	{
		/**
		 * @param {QRCodeScannerProps} props
		 */
		constructor(props)
		{
			super(props);

			const {
				ui,
				redirectUrl = '',
				external = false,
				url = null,
				analyticsSection = '',
			} = props;

			this.redirectUrl = redirectUrl;
			/** @type {LayoutWidget|null} */
			this.parentLayout = ui;
			this.analyticsSection = analyticsSection;
			this.url = url;
			this.state = { external };
			this.loadingTimeout = null;
		}

		handleOnSuccess()
		{
			const { onsuccess } = this.props;

			if (onsuccess)
			{
				onsuccess();
			}
		}

		render()
		{
			const { external = false, accepted = false } = this.state;
			if (external)
			{
				if (accepted === true)
				{
					return View(
						{
							style: {
								justifyContent: 'flex-start',
								alignItems: 'center',
							},
						},
						View({ style: { flex: 1, justifyContent: 'center' } }, Image({
							style: {
								opacity: 0.8,
								width: 200,
								selfAlign: 'center',
								height: 200,
							},
							svg: { uri: withCurrentDomain(`${pathToAssets}/qr.svg`) },
						})),
						this.successView(),
					);
				}

				return this.renderAcceptBox((accepted) => {
					if (accepted)
					{
						this.setState({ accepted }, () => {
							if (this.url)
							{
								this.onResult({ value: this.url });
							}
						});
					}
					else
					{
						this.parentLayout.close();
					}
				});
			}

			return View({}, this.cameraView());
		}

		renderAcceptBox(resolve)
		{
			return Box(
				{
					footer: this.renderAcceptBoxFooter(resolve),
					withScroll: true,
				},
				View(
					{
						style: {
							flexDirection: 'column',
							alignItems: 'center',
							paddingVertical: Indent.XL3.toNumber(),
							paddingHorizontal: Indent.XL4.toNumber(),
						},
					},
					this.renderAcceptBoxImage(),
					this.renderAcceptBoxDescription(),
				)
			)
		}

		renderAcceptBoxFooter(resolve)
		{
			return BoxFooter(
				{},
				View(
					{
						style: {
							flexDirection: 'column',
							alignItems: "center",
						}
					},
					this.renderAcceptDialogAgreeButton(resolve),
					this.renderAcceptDialogCancelButton(resolve),
				),
			);
		}

		renderAcceptBoxImage()
		{
			return Image({
				style: {
					alignSelf: 'center',
					marginVertical: Indent.L.toNumber(),
					width: 124,
					height: 142,
				},
				uri: withCurrentDomain(`${pathToAssets}/${AppTheme.id}/qr_authorization.webp`),
			});
		}

		renderAcceptBoxDescription()
		{
			return View(
				{
					style: {
						alignItems: 'center',
						marginTop: Indent.XL3.toNumber(),
						paddingHorizontal: Indent.XL4.toNumber(),
					},
				},
				Text1({
					style: {
						textAlign: 'center',
					},
					text: Loc.getMessage('QR_WARNING_DESCRIPTION_PART_1'),
				}),
				Link1({
					text: Loc.getMessage('QR_WARNING_DOMAIN_LINK', {
						'#DOMAIN#': currentDomain,
					}),
				}),
				Text1({
					style: {
						textAlign: 'center',
					},
					text: Loc.getMessage('QR_WARNING_DESCRIPTION_PART_2'),
				}),
			);
		}

		renderAcceptDialogAgreeButton(resolve)
		{
			return Button({
				text: Loc.getMessage('ACCEPT_QR_AUTH'),
				design: ButtonDesign.FILLED,
				size: ButtonSize.L,
				stretched: true,
				onClick: () => {
					if (resolve)
					{
						resolve(true);
					}
				},
			});
		}

		renderAcceptDialogCancelButton(resolve)
		{
			return Button({
				text: Loc.getMessage('DECLINE_QR_AUTH'),
				design: ButtonDesign.PLAN_ACCENT,
				size: ButtonSize.L,
				style: {
					marginTop: Indent.L.toNumber(),
				},
				onClick: () => {
					if (resolve)
					{
						resolve(false);
					}
				},
			});
		}

		/**
		 * @returns {ReturnType<typeof View>}
		 */
		cameraView()
		{
			return View(
				{
					style: {
						backgroundColor: AppTheme.colors.bgContentPrimary,
						alignItems: 'center',
						justifyContent: 'center',
						padding: 10,
					},
				},
				CameraView({
					style: {
						borderRadius: 12,
						height: '100%',
						width: '100%',
						borderWidth: 0.5,
						borderColor: AppTheme.colors.bgSeparatorPrimary,
						backgroundColor: AppTheme.colors.bgContentTertiary,
					},
					scanTypes: ['qr_code'],
					result: this.onResult.bind(this),
					error: (error) => console.error(error),
					ref: (ref) => {
						this.cameraRef = ref;
					},
				}),
				this.successView(),
			);
		}

		/**
		 * @returns {ReturnType<typeof View>}
		 */
		successView()
		{
			return View({
				style: {
					position: 'absolute',
					height: '100%',
					width: '100%',
					opacity: 0,
					borderRadius: 12,
					justifyContent: 'center',
					backgroundColor: AppTheme.colors.accentMainSuccess,
				},
				ref: (view) => {
					this.successOverlay = view;
				},
			}, Image({
				style: {
					alignSelf: 'center',
					alignItems: 'center',
					resizeMode: 'contain',
					width: 180,
					height: 180,
				},
				svg: { uri: withCurrentDomain(`${pathToAssets}/success.svg?2`)},
			}));
		}

		/**
		 * @param {{ value: string }} result
		 */
		onResult({ value })
		{
			clearTimeout(this.loadingTimeout);
			if (this.cameraRef)
			{
				this.cameraRef.setScanEnabled(false);
			}
			const loadingTimeout = setTimeout(() => {
				// eslint-disable-next-line no-undef
				notify.showIndicatorLoading();
			}, 100);
			this.loadingTimeout = loadingTimeout;

			authorizeByUrl(value, this.redirectUrl)
				.then(() => {
					clearTimeout(loadingTimeout);
					if (this.loadingTimeout === loadingTimeout)
					{
						this.loadingTimeout = null;
					}

					const event = new AnalyticsEvent({
						tool: 'intranet',
						category: 'activation',
						event: 'auth_complete',
						type: 'auth',
						c_section: this.analyticsSection,
						c_sub_section: 'qrcode',
						p1: 'platform_web',
						p3: `userId_${env.userId}`,
					});
					event.send();
					this.handleOnSuccess();
					Notify.hideCurrentIndicator();

					if (this.successOverlay)
					{
						this.successOverlay.animate({
							duration: 1000,
							opacity: 0.8,
						});
					}

					setTimeout(() => {
						this.parentLayout.close();
						this.parentLayout = null;
					}, 1000);
				})
				.catch((error) => {
					clearTimeout(loadingTimeout);
					if (this.loadingTimeout === loadingTimeout)
					{
						this.loadingTimeout = null;
					}

					const message = error?.message ?? error?.[0]?.message ?? Loc.getMessage('WRONG_QR_MSGVER_1');
					Notify.showIndicatorError({ text: message, fallbackText: message, hideAfter: 2000 });
					if (this.cameraRef)
					{
						setTimeout(() => this.cameraRef.setScanEnabled(true), 3000);
					}
				});
		}
	}

	module.exports = {
		QRCodeScannerComponent,
	};
});
