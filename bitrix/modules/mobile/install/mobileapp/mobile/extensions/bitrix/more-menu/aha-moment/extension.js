/**
 * @module more-menu/aha-moment
 */
jn.define('more-menu/aha-moment', (require, exports, module) => {
	const { makeLibraryImagePath } = require('asset-manager');
	const { Tourist } = require('tourist');
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { AhaMoment } = require('ui-system/popups/aha-moment');
	const { RefRegistry } = require('more-menu/ref-registry');
	const { MoreMenuAnalytics, AHA_EVENT_KEY } = require('more-menu/analytics');
	const { MyCompany } = require('my-company');
	const {
		AhaType,
		buildViewAhaMoment,
		sendMyCompanyEvent,
		setActiveAhaMoment,
		clearActiveAhaMoment,
		resolveMenuEntry,
	} = require('my-company/analytics');
	const { Indent } = require('tokens');

	const TYPE = {
		INVITATION: 'invitation',
		RELOCATION: 'relocation',
		CALL_LIST: 'call_list',
		MAIL_LIST: 'mail_list',
		MY_COMPANY_RELOCATION: 'my_company_relocation',
		MY_COMPANY_INVITE: 'my_company_invite',
	};

	const TYPE_CONFIG = {
		[TYPE.INVITATION]: {
			buttonText: Loc.getMessage('MOBILE_MENU_AHA_MOMENT_INVITATION_BUTTON'),
			imageName: 'invite.png',
			refKey: 'my_company_entry_plate',
			legacyRefKey: 'company_users_invite_button',
			testId: 'more-menu-aha-moment-invitation',
		},
		[TYPE.RELOCATION]: {
			badgeCode: 'more',
			imageName: 'ava-menu_relocation.png',
			testId: 'more-menu-aha-moment-relocation',
		},
		[TYPE.CALL_LIST]: {
			refKey: 'call_list_menu_settings_button',
			buttonText: Loc.getMessage('MOBILE_MENU_AHA_MOMENT_MENU_SETTINGS_BUTTON'),
			imageName: 'invite.png',
			testId: 'more-menu-aha-moment-call-list',
			analyticsEvents: {
				popup_show: AHA_EVENT_KEY.CALL_LIST_POPUP_SHOW,
				click_set_menu: AHA_EVENT_KEY.CALL_LIST_CLICK_SET_MENU,
			},
		},
		[TYPE.MAIL_LIST]: {
			refKey: 'mail_list_menu_settings_button',
			buttonText: Loc.getMessage('MOBILE_MENU_AHA_MOMENT_MENU_SETTINGS_BUTTON'),
			imageName: 'mail.png',
			testId: 'more-menu-aha-moment-mail-list',
		},
		[TYPE.MY_COMPANY_RELOCATION]: {
			imageName: 'zephyr-employees.png',
			refKey: 'my_company_entry_plate',
			testId: 'more-menu-aha-moment-my-company-relocation',
			ahaType: AhaType.MIGRATION,
		},
		[TYPE.MY_COMPANY_INVITE]: {
			imageName: 'zephyr-employees.png',
			refKey: 'my_company_entry_plate',
			testId: 'more-menu-aha-moment-my-company-invite',
			ahaType: AhaType.BANNER_GONE,
		},
	};

	// the argument the section reads to highlight the card of the employees
	const EMPLOYEES_HIGHLIGHT = 'employees';

	/**
	 * @typedef {Object} AhaMomentDto
	 * @property {string} type
	 * @property {string} title
	 * @property {string} description
	 * @property {string} [eventName]
	 */
	class AhaMomentFactory
	{
		static isFirstTimeEvent(eventName)
		{
			if (!Type.isStringFilled(eventName))
			{
				return true;
			}

			return Tourist.firstTime(eventName);
		}

		/**
		 * @param {AhaMomentDto} dto
		 * @param {object} menuNavigator
		 * @param {LayoutWidget} [parentWidget] the root widget of the tab, the parent of what the moment opens
		 * @return {Object|null}
		 */
		static createConfig(dto, menuNavigator, parentWidget = null)
		{
			const { type, title, description } = dto || {};

			if (!title || !description)
			{
				return null;
			}

			switch (type)
			{
				case TYPE.INVITATION:
					return null;
				case TYPE.RELOCATION:
					return this.buildRelocationConfig(dto);
				case TYPE.CALL_LIST:
					return this.buildTabPresetConfig(dto, TYPE.CALL_LIST);
				case TYPE.MAIL_LIST:
					return this.buildTabPresetConfig(dto, TYPE.MAIL_LIST);
				case TYPE.MY_COMPANY_RELOCATION:
				case TYPE.MY_COMPANY_INVITE:
					return this.buildMyCompanyConfig(dto, type, parentWidget);
				default:
					return null;
			}
		}

		static buildInvitationConfig(dto, menuNavigator)
		{
			const { eventName, title, description } = dto || {};
			if (!this.isFirstTimeEvent(eventName))
			{
				return null;
			}

			const def = TYPE_CONFIG[TYPE.INVITATION];
			const {
				imageName,
				buttonText,
				testId,
				refKey,
				legacyRefKey,
			} = def;

			return {
				testId,
				refKey: menuNavigator.restrictions?.canUseMyCompany ? refKey : legacyRefKey,
				title,
				description,
				image: imageName && Image({
					testId: `${testId}-image`,
					uri: makeLibraryImagePath(imageName, 'more-menu'),
					style: { width: 78, height: 78 },
				}),
				buttonText,
				onClick: () => {
					try
					{
						menuNavigator.onInviteNotification(false);
					}
					catch (error)
					{
						console.error('navigator error', error);
					}
				},
				shouldShowImageBackgroundColor: false,
				delay: 500,
				disableHideByOutsideClick: false,
			};
		}

		static buildRelocationConfig(dto)
		{
			const { eventName, title, description } = dto || {};
			if (!this.isFirstTimeEvent(eventName))
			{
				return null;
			}
			const def = TYPE_CONFIG[TYPE.RELOCATION];
			const { imageName, badgeCode, testId } = def;

			return {
				testId,
				targetRef: badgeCode,
				title,
				description,
				image: imageName && Image({
					testId: `${testId}-image`,
					uri: makeLibraryImagePath(imageName, 'more-menu'),
					style: { width: 78, height: 78 },
				}),
				onHide: () => {
					if (Type.isStringFilled(eventName))
					{
						Tourist.remember(eventName);
					}
				},
				shouldShowImageBackgroundColor: false,
				disableHideByOutsideClick: false,
			};
		}

		static buildTabPresetConfig(dto, type)
		{
			const { eventName, title, description } = dto || {};
			if (!this.isFirstTimeEvent(eventName))
			{
				return null;
			}
			const def = TYPE_CONFIG[type];
			const { refKey, buttonText, imageName, testId, analyticsEvents } = def;

			return {
				refKey,
				testId,
				title,
				description,
				image: imageName && Image({
					testId: `${testId}-image`,
					uri: makeLibraryImagePath(imageName, 'more-menu'),
					style: { width: 78, height: 78, marginBottom: 30 },
				}),
				buttonText,
				onClick: () => {
					if (analyticsEvents && analyticsEvents.click_set_menu)
					{
						MoreMenuAnalytics.sendAhaMomentEvent(analyticsEvents.click_set_menu);
					}

					if (Type.isStringFilled(eventName))
					{
						Tourist.remember(eventName);
					}
					const { inAppUrl } = require('in-app-url');
					inAppUrl.open('/settings/tab.presets');
				},
				onShow: () => {
					if (analyticsEvents && analyticsEvents.popup_show)
					{
						MoreMenuAnalytics.sendAhaMomentEvent(analyticsEvents.popup_show);
					}
				},
				onHide: () => {
					if (Type.isStringFilled(eventName))
					{
						Tourist.remember(eventName);
					}
				},
				delay: 500,
				shouldShowImageBackgroundColor: false,
				disableHideByOutsideClick: false,
			};
		}

		static buildMyCompanyConfig(dto, type, parentWidget = null)
		{
			const { eventName, title, description } = dto || {};
			if (!this.isFirstTimeEvent(eventName))
			{
				return null;
			}

			const {
				refKey,
				imageName,
				testId,
				ahaType,
			} = TYPE_CONFIG[type];
			let isShown = false;
			const handleShow = () => {
				setActiveAhaMoment(ahaType);
				if (isShown)
				{
					return;
				}

				isShown = true;
				if (Type.isStringFilled(eventName))
				{
					Tourist.rememberFirstTime(eventName);
				}

				sendMyCompanyEvent(buildViewAhaMoment(ahaType));
			};

			const handleTargetClick = () => {
				MyCompany.open({
					highlight: EMPLOYEES_HIGHLIGHT,
					context: { parentWidget },
					entry: resolveMenuEntry(),
				}).catch(console.error);
			};

			return {
				refKey,
				testId,
				title,
				description,
				image: Image({
					testId: `${testId}-image`,
					uri: makeLibraryImagePath(imageName, 'my-company', undefined, false),
					style: {
						width: 96,
						height: 96,
						marginLeft: -Indent.XL.toNumber(),
						marginBottom: -Indent.XL.toNumber(),
						padding: 0,
					},
					resizeMode: 'contain',
				}),
				onTargetClick: handleTargetClick,
				onShow: handleShow,
				onHide: () => clearActiveAhaMoment(),
				targetParams: { useHighlight: false },
				shouldShowImageBackgroundColor: false,
				disableHideByOutsideClick: true,
			};
		}
	}

	/**
	 * @param {AhaMomentDto} dto
	 * @param {MenuNavigator} menuNavigator
	 * @param {function} [onComplete]
	 * @param {function} [canShow]
	 * @param {LayoutWidget} [parentWidget] the root widget of the tab, the parent of what the moment opens
	 * @return {boolean} wasScheduled
	 */
	const showAhaMoment = (dto, menuNavigator, onComplete = null, canShow = null, parentWidget = null) => {
		let isCompleted = false;
		const complete = () => {
			if (isCompleted)
			{
				return;
			}

			isCompleted = true;
			onComplete?.();
		};

		const config = AhaMomentFactory.createConfig(dto, menuNavigator, parentWidget);
		if (!config)
		{
			complete();

			return false;
		}

		const { onHide, targetRef: directTargetRef } = config;
		const show = (targetRef) => {
			if (canShow && !canShow())
			{
				complete();

				return;
			}

			try
			{
				AhaMoment.show({
					...config,
					canShow,
					targetRef,
					onShowSkipped: complete,
					onHide: () => {
						try
						{
							onHide?.();
						}
						finally
						{
							complete();
						}
					},
				});
			}
			catch (error)
			{
				console.error('AhaMoment show error', error);
				complete();
			}
		};

		const refKey = config?.refKey;
		if (Type.isStringFilled(refKey))
		{
			RefRegistry.waitFor(refKey, 4000)
				.then((ref) => {
					if (!ref)
					{
						complete();

						return;
					}

					show(ref);
				})
				.catch((error) => {
					console.error('RefRegistry error', error);
					complete();
				});

			return true;
		}

		show(directTargetRef);

		return true;
	};

	module.exports = { AhaMomentFactory, showAhaMoment };
});
