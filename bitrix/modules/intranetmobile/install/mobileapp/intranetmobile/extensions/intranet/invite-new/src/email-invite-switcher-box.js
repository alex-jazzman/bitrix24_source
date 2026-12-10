/**
 * @module intranet/invite-new/src/email-invite-switcher-box
 */
jn.define('intranet/invite-new/src/email-invite-switcher-box', (require, exports, module) => {
	const { Loc } = require('loc');
	const { makeLibraryImagePath } = require('asset-manager');
	const { Box, BoxFooter } = require('ui-system/layout/box');
	const { createTestIdGenerator } = require('utils/test');
	const {
		Button,
		ButtonSize,
		ButtonDesign,
	} = require('ui-system/form/buttons/button');
	const { Color, Indent, Component, Corner } = require('tokens');
	const { Text2, Text5 } = require('ui-system/typography/text');
	const { Icon } = require('assets/icons');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { MailDialog } = require('mail/dialog');
	const { IconView } = require('ui-system/blocks/icon');
	const { H4, H5 } = require('ui-system/typography/heading');
	const { showErrorToast } = require('toast');

	/**
	 * @param {Object} props
	 * @param {number} [props.height]
	 * @param {Function} [props.onInviteButtonClick]
	 * @param {Function} [props.onInviteByBitrix24ButtonClick]

	 * @class EmailInviteSwitcherBox
	 */
	class EmailInviteSwitcherBox extends LayoutComponent
	{
		constructor(props)
		{
			super(props);
			this.getTestId = createTestIdGenerator({
				prefix: 'email-invite-switcher',
			});
			this.state = {
				mailboxStatus: 'loading',
			};
		}

		componentDidMount()
		{
			this.#setMailBoxStatus();
		}

		/**
		 * @param {Object} params
		 * @param {Function} params.onClose
		 * @param {number} [params.height]
		 * @param {LayoutComponent} [params.parentWidget]
		 * @param {Function} [params.onInviteButtonClick]
		 * @param {Function} [params.onInviteByBitrix24ButtonClick]
		 * @returns {Promise<EmailInviteSwitcherBox>}
		 */
		static async open(params)
		{
			const { onClose } = params;
			const parentWidget = params.parentWidget ?? PageManager;
			const inviteSwitcherBox = new EmailInviteSwitcherBox(params);
			const backdropTitle = Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_TOP_TITLE');

			const config = {
				enableNavigationBarBorder: false,
				titleParams: {
					text: backdropTitle,
					type: 'dialog',
				},
				modal: true,
				backdrop: {
					showOnTop: false,
					onlyMediumPosition: false,
					mediumPositionHeight: 590,
					bounceEnable: true,
					swipeAllowed: true,
					swipeContentAllowed: false,
					horizontalSwipeAllowed: false,
					shouldResizeContent: true,
					adoptHeightByKeyboard: true,
				},
				onReady: (readyLayout) => {
					inviteSwitcherBox.setLayout(readyLayout);
					readyLayout.showComponent(inviteSwitcherBox);

					readyLayout.on('onViewRemoved', () => {
						onClose?.();
					});
				},
			};

			await parentWidget.openWidget('layout', config);

			return inviteSwitcherBox;
		}

		/**
		 * @public
		 */
		getLayout()
		{
			return this.layout;
		}

		/**
		 * @public
		 * @param {PageManager} widget
		 */
		setLayout(widget = null)
		{
			this.layout = widget;
		}

		render()
		{
			return Box(
				{
					style: {
						paddingVertical: Indent.XL.toNumber(),
					},
					footer: this.#renderBoxFooter(),
					safeArea: {
						bottom: false,
					},
				},
				View(
					{
						style: {
							width: '100%',
							paddingHorizontal: Component.paddingLr.toNumber(),
						},
					},
					this.#renderImage(),
					this.#renderDescription(),
				),
			);
		}

		#renderDescription()
		{
			return Text2({
				color: Color.base2,
				style: {
					marginTop: Indent.XL.toNumber(),
					textAlign: 'center',
				},
				text: Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_DESCRIPTION'),
			});
		}

		#renderImage()
		{
			const uri = makeLibraryImagePath('invite-by-email.webp', 'invite', 'intranet');
			if (!uri)
			{
				return null;
			}

			return View(
				{
					style: {
						alignItems: 'center',
					},
				},
				Image({
					resizeMode: 'contain',
					style: {
						width: '100%',
						height: 148,
					},
					uri,
				}),
			);
		}

		#renderBoxFooter()
		{
			return BoxFooter(
				{
					safeArea: true,
					testId: this.getTestId('box-footer'),
				},
				this.state.mailboxStatus === 'available' ? this.#renderInviteByBitrix24MailButton() : this.#renderBannerButton(),
				Text2({
					style: {
						marginTop: Indent.XL3.toNumber(),
						marginBottom: Indent.L.toNumber(),
					},
					text: Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_FOOTER_TITLE'),
					color: Color.base4,
				}),
				this.#renderBoxFooterButton(
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_INVITE_BY_BITRIX24_BUTTON_TITLE'),
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_INVITE_BY_BITRIX24_BUTTON_DESCRIPTION'),
					Icon.MAIL_SEND,
					this.#onInviteByBitrix24ButtonClick,
					'invite-by-bitrix24-button',
					true,
				),
				this.#renderBoxFooterButton(
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_INVITE_BY_MAIL_BUTTON_TITLE'),
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_INVITE_BY_MAIL_BUTTON_DESCRIPTION'),
					Icon.MAIL,
					this.#onInviteButtonClick,
					'invite-by-mail-button',
				),
			);
		}

		#renderBannerButton()
		{
			return View(
				{
					testId: this.getTestId('connect-bitrix24mail-button'),
					style: {
						flexDirection: 'row',
						alignItems: 'center',
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingVertical: Indent.L.toNumber(),
						borderRadius: Corner.XL2.toNumber(),
						borderColor: Color.accentSoftBlue1.toHex(),
						borderWidth: 1,
						backgroundColor: Color.accentSoftBlue2.toHex(),
					},
					onClick: this.state.mailboxStatus === 'absent' ? this.#onConnectBitrix24MailButtonClick : null,
				},
				this.#renderButtonIcon(
					Icon.SEND_VIA_BITRIX,
					Color.accentMainLink,
					null,
					Indent.XL3.toNumber()
				),
				this.#renderButtonText(
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_CONNECT_BITRIX24_MAIL_BUTTON_TITLE'),
					Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_CONNECT_BITRIX24_MAIL_BUTTON_DESCRIPTION'),
					true,
				),
				this.#renderButtonIcon(null, Color.accentMainLink, Indent.XL3.toNumber()),
			)
		}

		#renderInviteByBitrix24MailButton()
		{
			return Button({
				testId: this.getTestId('invite-by-bitrix24mail-button'),
				size: ButtonSize.L,
				text: Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_INVITE_BY_BITRIX24_MAIL_BUTTON_TITLE'),
				leftIcon: Icon.SEND_VIA_BITRIX,
				design: ButtonDesign.PRIMARY,
				stretched: true,
				onClick: this.#onInviteByBitrix24MailButtonClick,
			});
		}

		#renderBoxFooterButton(
			title = '',
			description = '',
			icon = null,
			onClickHandler = null,
			testId = '',
			bottomBorder = false,
		)
		{
			return View(
				{
					testId: this.getTestId(testId),
					style: {
						flexDirection: 'row',
						alignItems: 'center',
					},
					onClick: onClickHandler,
				},
				View(
					{
						style: {
							flexDirection: 'row',
							justifyContent: 'center',
							alignItems: 'center',
							marginRight: Indent.XL2.toNumber(),
							padding: Indent.L.toNumber(),
							maxWidth: 48,
							borderRadius: Corner.M.toNumber(),
							backgroundColor: Color.accentSoftBlue2.toHex(),
						}
					},
					this.#renderButtonIcon(icon, Color.accentMainLink),
				),
				View(
					{
						style: {
							flex: 2,
							flexDirection: 'row',
							alignItems: 'center',
							paddingVertical: Indent.XL2.toNumber(),
							borderBottomWidth: bottomBorder ? 1 : null,
							borderBottomColor: bottomBorder ? Color.base7.toHex() : null,
						},
					},
					this.#renderButtonText(title, description),
					this.#renderButtonIcon(null, Color.base4, Indent.XL2.toNumber()),
				),
			);
		}

		#renderButtonText(title = '', description = '', isBannerCase = false)
		{
			let titlePreset = H4({
				style: {
					marginBottom: Indent.M.toNumber(),
				},
				numberOfLines: 1,
				ellipsize: 'end',
				text: title,
			});
			if (isBannerCase)
			{
				titlePreset = H5({
					style: {
						marginBottom: Indent.XS.toNumber(),
					},
					color: Color.accentMainLink,
					numberOfLines: 1,
					ellipsize: 'end',
					text: title,
				});
			}

			return View(
				{
					style: {
						flex: 2,
					},
				},
				titlePreset,
				Text5({
					numberOfLines: 2,
					ellipsize: 'end',
					text: description,
					color: Color.base4,
				}),
			);
		}

		#renderButtonIcon(icon = null, color = null, marginLeft = null, marginRight = null)
		{
			return IconView({
				style: {
					marginLeft: marginLeft,
					marginRight: marginRight,
				},
				icon: icon ?? Icon.CHEVRON_TO_THE_RIGHT_SIZE_M,
				size: 28,
				color: color,
			});
		}

		async #setMailBoxStatus()
		{
			try
			{
				this.setState({ mailboxStatus: 'loading' });
				const response = await (new RunActionExecutor('mail.mailboxconnecting.getAvailableMailboxes', {}))
					.setCacheId(`intranet.invite.availableMailboxes.${currentDomain}.${env.userId}`)
					.setCacheTtl(86400)
					.setCacheHandler((response) => {
						this.#applyMailBoxResponseData(response);
					})
					.call(true);

				if (response.status !== 'success')
				{
					this.setState({ mailboxStatus: 'error' });
					showErrorToast({
						message: Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_DESCRIPTION_GET_AVAILABLE_MAILBOXES_ERROR_TOAST'),
						buttonText: Loc.getMessage('INVITE_BY_EMAIL_SWITCHER_BOX_DESCRIPTION_GET_AVAILABLE_MAILBOXES_ERROR_BUTTON_TEXT'),
						onButtonTap: () => {
							this.state.mailboxStatus !== 'loading' ? this.#setMailBoxStatus() : null;
						},
					}, this.getLayout());
				}
				this.#applyMailBoxResponseData(response);
			}
			catch (e)
			{
				console.error(e);
			}
		}

		#applyMailBoxResponseData(response)
		{
			if (Array.isArray(response.data))
			{
				this.setState({ mailboxStatus: response.data?.length > 0 ? 'available' : 'absent' });
			}
		}

		#onInviteButtonClick = () => {
			this.props.onInviteButtonClick?.();
		};

		#onInviteByBitrix24ButtonClick = () => {
			this.props.onInviteByBitrix24ButtonClick?.();
		};

		#onConnectBitrix24MailButtonClick = () => {
			MailDialog.show({
				type: MailDialog.CONNECTING_MAIL_TYPE,
				parentWidget: this.layout,
				successCallback: async () => {
					await this.#setMailBoxStatus();
				},
			});
		};

		#onInviteByBitrix24MailButtonClick = () => {
			this.props.onInviteByBitrix24MailButtonClick?.();
		}
	}

	module.exports = {
		EmailInviteSwitcherBox,
	};
});
