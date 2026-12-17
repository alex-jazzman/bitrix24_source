import { ajax as Ajax, Loc, Tag, Text, Event, Dom, Type} from 'main.core';
import 'ui.forms';
import 'ui.icon-set.actions';
import 'ui.icon-set.main';
import { EventEmitter } from 'main.core.events';
import { Section, Row, SeparatorRow } from 'ui.section';
import { Checker, Selector, SingleChecker, UserSelector, TextInput, FieldFactory } from 'ui.form-elements.view';
import { Switcher, SwitcherSize } from 'ui.switcher';
import { Popup } from 'main.popup';
import { SettingsSection, SettingsField, SettingsRow, BaseSettingsPage, ErrorCollection } from 'ui.form-elements.field';
import { PushOtp } from 'intranet.notify-banner.push-otp';
import { AirButtonStyle, Button, CloseButton } from "ui.buttons";
import {MessageBox} from "ui.dialogs.messagebox";
import { OtpDisableConfirm } from './otp-disable-confirm';

const OTP_PERIOD_HINT_TEST_ID = 'intranet-settings-security-otp-period-hint';
const OTP_DISABLED_BY_TEST_ID = 'intranet-settings-security-otp-disabled-by-note';
const OTP_SWITCHER_TEST_ID = 'intranet-settings-security-otp-switcher';
const OTP_PERIOD_SELECTOR_TEST_ID = 'intranet-settings-security-otp-period-selector';

export class SecurityPage extends BaseSettingsPage
{
	#otpChecker: ?Checker;
	#otpSelector: ?Selector;
	#otpPopup: ?Popup;
	#otpDisableConfirm: ?OtpDisableConfirm;
	#otpPeriodHintId: string = `intranet-settings-otp-period-hint-${Text.getRandom().toLowerCase()}`;

	constructor()
	{
		super();
		this.titlePage = Loc.getMessage('INTRANET_SETTINGS_TITLE_PAGE_SECURITY');
		this.descriptionPage = Loc.getMessage('INTRANET_SETTINGS_DESCRIPTION_PAGE_SECURITY_MSGVER_2');
	}

	getType(): string
	{
		return 'security';
	}

	appendSections(contentNode: HTMLElement): void
	{
		const isBitrix24 = this.hasValue('IS_BITRIX_24') && this.getValue('IS_BITRIX_24');
		if (this.hasValue('SECURITY_OTP_ENABLED') && this.getValue('SECURITY_OTP_ENABLED'))
		{
			this.#buildOTPSection()?.renderTo(contentNode);
		}

		this.#buildDataLeakProtectionSection()?.renderTo(contentNode);
		this.#buildRestIntegrationSection()?.renderTo(contentNode);
		this.#buildVibecodePermissionSourceSection()?.renderTo(contentNode);

		// if (isBitrix24)
		// {
		// 	this.#buildPasswordRecoverySection().renderTo(contentNode);
		// }
		this.#buildDevicesHistorySection()?.renderTo(contentNode);
		this.#buildEventLogSection()?.renderTo(contentNode);
		if (isBitrix24)
		{
			this.#buildAccessIPSection()?.renderTo(contentNode);
			this.#buildBlackListSection()?.renderTo(contentNode);
		}
	}

	#buildOTPSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionOtp'))
		{
			return ;
		}
		const otpSection = new Section(this.getValue('sectionOtp'));

		const section = new SettingsSection({
			section: otpSection,
			parent: this,
		});

		const descriptionRow = new Row({
			content: this.#getOTPDescription().getContainer(),
		});
		new SettingsRow({
			row: descriptionRow,
			parent: section,
		});

		let securityOtpCheckerRow = null;
		let securityOtpPeriodSelectorRow = null;
		let securityOtpDisabledByRow = null;
		let securityOtpPeriodHintRow = null;

		if (this.hasValue('SECURITY_OTP'))
		{
			Dom.attr(this.#getOTPChecker().getInputNode(), 'data-testid', OTP_SWITCHER_TEST_ID);

			securityOtpCheckerRow = new Row({
				content: this.#getOTPChecker().render(),
				separator: this.#getOTPChecker().isChecked() ? '' : 'bottom',
				className: this.#getOTPChecker().isChecked() ? '' : '--block',
			});
			new SettingsRow({
				row: securityOtpCheckerRow,
				parent: section,
			});

			const disabledByText = this.#getOTPDisabledByText();

			if (disabledByText !== null)
			{
				securityOtpDisabledByRow = new Row({
					content: this.#createOTPNoteAlert(disabledByText, OTP_DISABLED_BY_TEST_ID).getContainer(),
				});
				new SettingsRow({
					row: securityOtpDisabledByRow,
					parent: section,
				});
			}

			Dom.attr(
				this.#getOTPPeriodSelector().getInputNode(),
				'data-testid',
				OTP_PERIOD_SELECTOR_TEST_ID,
			);

			securityOtpPeriodSelectorRow = new Row({
				content: this.#getOTPPeriodSelector().render(),
				isHidden: !this.#getOTPChecker().isChecked(),
			});
			new SettingsRow({
				row: securityOtpPeriodSelectorRow,
				parent: section,
			});

			const otpPeriodHintNode = this.#createOTPNoteAlert(
				Loc.getMessage('INTRANET_SETTINGS_FIELD_HINT_OTP_SWITCHING_PERIOD'),
				OTP_PERIOD_HINT_TEST_ID,
			).getContainer();
			Dom.attr(otpPeriodHintNode, 'id', this.#otpPeriodHintId);

			securityOtpPeriodHintRow = new Row({
				content: otpPeriodHintNode,
				isHidden: !this.#getOTPChecker().isChecked(),
			});
			new SettingsRow({
				row: securityOtpPeriodHintRow,
				parent: section,
			});
			this.#describeOTPPeriodSelector(this.#getOTPChecker().isChecked());
		}

		if (this.hasValue('fieldMessengerConfirmation'))
		{
			const messengerConfirmation = new Checker(this.getValue('fieldMessengerConfirmation'));
			new SettingsRow({
				parent: section,
				child: new SettingsField({
					fieldView: messengerConfirmation,
				}),
			});
		}

		if (this.hasValue('fieldAllowSkipDeviceConnect'))
		{
			const allowSkipDeviceConnectChecker = new Checker(this.getValue('fieldAllowSkipDeviceConnect'));
			const allowSkipDeviceConnectRow = new Row({
				content: allowSkipDeviceConnectChecker.render(),
			});
			new SettingsRow({
				row: allowSkipDeviceConnectRow,
				parent: section,
			});
		}

		if (this.hasValue('fieldAdminOtpBotNotifications'))
		{
			const adminOtpBotNotificationsChecker = new Checker(this.getValue('fieldAdminOtpBotNotifications'));
			const adminOtpBotNotificationsRow = new Row({
				content: adminOtpBotNotificationsChecker.render(),
			});
			new SettingsRow({
				row: adminOtpBotNotificationsRow,
				parent: section,
			});
		}

		if (this.hasValue('fieldSecurityOtpEmailFrom'))
		{
			const otpEmailFrom = new TextInput(this.getValue('fieldSecurityOtpEmailFrom'));
			new SettingsRow({
				parent: section,
				child: new SettingsField({
					fieldView: otpEmailFrom,
				}),
			});
		}

		if (this.hasValue('SECURITY_OTP'))
		{
			let securityOtpMessageChatCheckerRow = null;

			if (this.hasValue('SEND_OTP_PUSH'))
			{
				const switcherWrapper = Tag.render`
					<div class="settings-switcher-wrapper">
						<div class="settings-security-message-switcher"/>
					</div>
				`;
				new SingleChecker({
					switcher: new Switcher({
						node: switcherWrapper.querySelector('.settings-security-message-switcher'),
						inputName: 'SEND_OTP_PUSH',
						checked: this.getValue('SEND_OTP_PUSH'),
						size: SwitcherSize.small,
					}),
				});
				securityOtpMessageChatCheckerRow = new Row({
					content: switcherWrapper,
					isHidden: this.#isPushOtpProvider() || !this.#getOTPChecker().isChecked(),
				});
				switcherWrapper.append(Tag.render`<span class="settings-switcher-title">${
					Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_OTP_SWITCHING_MESSAGE_CHAT')
				}</span>`);
				new SettingsRow({
					row: securityOtpMessageChatCheckerRow,
					parent: section,
				});
			}

			if (this.hasValue('SECURITY_OTP_NEED_PUSH_OTP_BANNER') && this.getValue('SECURITY_OTP_NEED_PUSH_OTP_BANNER'))
			{
				const newOtpBanner = (new PushOtp({
					title: Loc.getMessage('INTRANET_SETTINGS_SECURITY_PUSH_OTP_BANNER_TITLE'),
					text: Loc.getMessage('INTRANET_SETTINGS_SECURITY_PUSH_OTP_BANNER_TEXT'),
					clickEnableBtn: () => {
						if (!this.getValue('SECURITY_IS_USER_OTP_ACTIVE'))
						{
							const messageBox = MessageBox.create({
								message: Loc.getMessage('INTRANET_SETTINGS_POPUP_OTP_ENABLE_MSGVER_1'),
								modal: true,
								useAirDesign: true,
								popupOptions: {
									closeByEsc: true,
									autoHide: true,
								},
								buttons: [
									new Button({
										text: Loc.getMessage('INTRANET_SETTINGS_POPUP_OTP_ENABLE_BUTTON_MSGVER_1'),
										style: AirButtonStyle.FILLED,
										useAirDesign: true,
										events: {
											click: () => {
												messageBox.close();
												BX.SidePanel.Instance.open(this.getValue('SECURITY_OTP_PATH'));
											},
										},
									}),
									new CloseButton({
										useAirDesign: true,
										style: AirButtonStyle.PLAIN_NO_ACCENT,
										onclick: () => {
											messageBox.close();
										},
									}),
								],
							});
							messageBox.show();

							return;
						}

						this.getAnalytic()?.addEventEnablePushOtp();
						Ajax.runAction('intranet.v2.Otp.activePushOtp').then(() => {
							this.reload();
							this.#otpChecker = null;
						}, (response) => {
							if (response.status === 'error')
							{
								ErrorCollection.showSystemError(response.errors[0].message);
							}
						});
					},
				})).render();

				const securityOtpBannerNewOtpRow = new Row({
					content: newOtpBanner,
				});

				new SettingsRow({
					row: securityOtpBannerNewOtpRow,
					parent: section,
				});
			}

			EventEmitter.subscribe(
				this.#getOTPChecker().switcher,
				'toggled',
				() => {
					if (this.getValue('SECURITY_IS_USER_OTP_ACTIVE') !== true && this.#getOTPChecker().isChecked())
					{
						this.#getOTPPopup().show();
						this.#getOTPChecker().cancel();
						this.#getOTPChecker().switcher.check(false, false);
						this.#getOTPChecker().switcher.inputNode?.form?.dispatchEvent(new window.Event('change'));

						return;
					}

					if (!this.#getOTPChecker().isChecked())
					{
						this.#getOTPDisableConfirm().confirm().then((isConfirmed) => {
							if (!isConfirmed)
							{
								return;
							}

							if (this.hasValue('SECURITY_OTP_ENABLED') && this.getValue('SECURITY_OTP_ENABLED'))
							{
								this.getAnalytic()?.addEventToggle2fa(false);
							}

							const rowsToHide = [
								securityOtpPeriodSelectorRow,
								securityOtpPeriodHintRow,
								securityOtpMessageChatCheckerRow,
							].filter((row) => row !== null);

							Dom.addClass(securityOtpCheckerRow.render(), '--bottom-separator --block');
							this.#moveFocusFromRows(rowsToHide, securityOtpCheckerRow.render());
							rowsToHide.forEach((row) => row.hide());
							securityOtpDisabledByRow?.show();
							this.#describeOTPPeriodSelector(false);
						});

						return;
					}

					if (this.hasValue('SECURITY_OTP_ENABLED') && this.getValue('SECURITY_OTP_ENABLED'))
					{
						this.getAnalytic()?.addEventToggle2fa(true);
					}

					Dom.removeClass(securityOtpCheckerRow.render(), '--bottom-separator --block');
					securityOtpDisabledByRow?.hide();
					securityOtpPeriodSelectorRow.show();
					securityOtpPeriodHintRow.show();
					securityOtpMessageChatCheckerRow?.show();
					this.#describeOTPPeriodSelector(true);
				},
			);
		}

		return section;
	}

	#describeOTPPeriodSelector(isHintVisible: boolean): void
	{
		Dom.attr(
			this.#getOTPPeriodSelector().getInputNode(),
			'aria-describedby',
			isHintVisible ? this.#otpPeriodHintId : null,
		);
	}

	#moveFocusFromRows(rows: Row[], targetNode: HTMLElement): void
	{
		const activeNode = document.activeElement;
		if (!Type.isDomNode(activeNode) || !rows.some((row) => row.render().contains(activeNode)))
		{
			return;
		}

		Dom.attr(targetNode, 'tabindex', '-1');
		targetNode.addEventListener(
			'focusout',
			() => Dom.attr(targetNode, 'tabindex', null),
			{ once: true },
		);
		targetNode.focus({ preventScroll: true });
	}

	#getOTPChecker(): Checker
	{
		if (this.#otpChecker instanceof Checker)
		{
			return this.#otpChecker;
		}

		if (this.hasValue('fieldSecurityOtp'))
		{
			this.#otpChecker = new Checker({
				inputName: this.getValue('fieldSecurityOtp').inputName,
				checked: this.getValue('fieldSecurityOtp').checked,
				title: this.getValue('fieldSecurityOtp').title,
				isEnable: this.getValue('fieldSecurityOtp').isEnable,
				hideSeparator: true,
				alignCenter: true,
				noMarginBottom: true,
			});
		}

		this.#otpChecker.renderLockElement = () => {
			return null;
		};

		return this.#otpChecker;
	}

	#getOTPPopup(): MessageBox
	{
		if (this.#otpPopup instanceof MessageBox)
		{
			return this.#otpPopup;
		}

		this.#otpPopup = MessageBox.create({
			popupOptions: {
				bindElement: this.#otpChecker.getInputNode(),
				closeByEsc: true,
				autoHide: true,
				overlay: false,
				angle: {
					offset: 200 - 15,
				},
				offsetLeft: this.#otpChecker.getInputNode().offsetWidth - 200 + 15,
			},
			message: Loc.getMessage('INTRANET_SETTINGS_POPUP_OTP_ENABLE_MSGVER_1'),
			modal: true,
			useAirDesign: true,
			buttons: [
				new Button({
					text: Loc.getMessage('INTRANET_SETTINGS_POPUP_OTP_ENABLE_BUTTON_MSGVER_1'),
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					events: {
						click: () => {
							this.#getOTPPopup().close();
							BX.SidePanel.Instance.open(this.getValue('SECURITY_OTP_PATH'));
						},
					},
				}),
				new CloseButton({
					useAirDesign: true,
					style: AirButtonStyle.PLAIN_NO_ACCENT,
					onclick: () => {
						this.#otpPopup.close();
					},
				}),
			],
		});

		return this.#otpPopup;
	}

	#getOTPDisableConfirm(): OtpDisableConfirm
	{
		if (this.#otpDisableConfirm instanceof OtpDisableConfirm)
		{
			return this.#otpDisableConfirm;
		}

		this.#otpDisableConfirm = new OtpDisableConfirm(this.#getOTPChecker());

		return this.#otpDisableConfirm;
	}

	#getOTPPeriodSelector(): Selector
	{
		if (this.#otpSelector instanceof Selector)
		{
			return this.#otpSelector;
		}

		this.#otpSelector = new Selector({
			label: Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_OTP_SWITCHING_PERIOD_MSGVER_1'),
			name: 'SECURITY_OTP_DAYS',
			items: this.getValue('SECURITY_OTP_DAYS').ITEMS,
			current: this.getValue('SECURITY_OTP_DAYS').CURRENT,
		});

		return this.#otpSelector;
	}

	#getOTPDisabledByText(): ?string
	{
		if (!this.hasValue('SECURITY_OTP_DISABLED_BY'))
		{
			return null;
		}

		const disabledBy = this.getValue('SECURITY_OTP_DISABLED_BY');
		const userName = Text.encode(disabledBy.USER_NAME ?? '');
		const date = Text.encode(disabledBy.DATE ?? '');

		if (userName === '')
		{
			return Loc.getMessage('INTRANET_SETTINGS_SECURITY_OTP_DISABLED_BY_UNKNOWN_USER', {
				'#DATE#': date,
			});
		}

		return Loc.getMessage('INTRANET_SETTINGS_SECURITY_OTP_DISABLED_BY', {
			'#DATE#': date,
			'#USER_NAME#': userName,
		});
	}

	#createOTPNoteAlert(text: string, testId: string): BX.UI.Alert
	{
		const alert = new BX.UI.Alert({
			text,
			inline: true,
			size: BX.UI.Alert.Size.SMALL,
			color: BX.UI.Alert.Color.PRIMARY,
			animated: true,
		});
		Dom.attr(alert.getContainer(), 'data-testid', testId);

		return alert;
	}

	#getOTPDescription(): BX.UI.Alert
	{
		return new BX.UI.Alert({
			text: this.#isPushOtpProvider() ? this.#getPushOTPDescriptionText() : this.#getOldOTPDescriptionText(),
			inline: true,
			size: BX.UI.Alert.Size.SMALL,
			color: BX.UI.Alert.Color.PRIMARY,
			animated: true,
		});
	}

	#getPushOTPDescriptionText(): string
	{
		if (this.#isHighPromoteModePushOtp())
		{
			return `
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_PUSH_OTP_HIGH_MODE', {
					'[HELP_LINK]': '<a class="ui-section__link" target="_blank" href="/settings/support.php">', 
					'[/HELP_LINK]': '</a>',
					'[BR]': '</br></br>'
				})}
				</br></br>
				<span class="settings-section-description-focus-text --security-info">
					<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=17728602')">
						${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
					</a>
				</span>
			`;
		}

		return `
			${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_PUSH_OTP', {'[BR]': '</br></br>'})}
			</br></br>
			<span class="settings-section-description-focus-text --security-info">
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_PUSH_OTP_WARNING', {'[SPAN]': '<span>', '[/SPAN]': '</span>'})}
				</br></br>
				<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=17728602')">
					${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
				</a>
			</span>
		`;
	}

	#isPushOtpProvider(): boolean
	{
		return this.hasValue('SECURITY_PUSH_OTP_PROVIDER_DEFAULT') && this.getValue('SECURITY_PUSH_OTP_PROVIDER_DEFAULT');
	}

	#isHighPromoteModePushOtp(): boolean
	{
		return this.#isPushOtpProvider() && this.hasValue('SECURITY_PUSH_OTP_PROVIDE_HIGH') && this.getValue('SECURITY_PUSH_OTP_PROVIDE_HIGH');
	}

	#getOldOTPDescriptionText(): string
	{
		return `
			${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_FIRST')}
			</br></br>
			<span class="settings-section-description-focus-text --security-info">
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_SECOND')}
				<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=17728602')">
					${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
				</a>
			</span>
		`;
	}

	#buildRestIntegrationSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionRestIntegration'))
		{
			return;
		}

		const restSection = new Section(this.getValue('sectionRestIntegration'));

		const settingsSection = new SettingsSection({
			section: restSection,
			parent: this,
		});

		if (this.hasValue('selectorIncomingWebhookCreateOwn'))
		{
			const webhookCreateOwnSelector = FieldFactory.createUserSelector({
				...this.getValue('selectorIncomingWebhookCreateOwn'),
				enableDepartments: true,
			});

			SecurityPage.addToSectionHelper(webhookCreateOwnSelector, settingsSection);
		}

		if (this.hasValue('selectorLocalAppCreate'))
		{
			const localAppCreateSelector = FieldFactory.createUserSelector({
				...this.getValue('selectorLocalAppCreate'),
				enableDepartments: true,
			});

			SecurityPage.addToSectionHelper(localAppCreateSelector, settingsSection);
		}

		if (this.hasValue('selectorPersonalAppCreate'))
		{
			const personalAppCreateSelector = FieldFactory.createUserSelector({
				...this.getValue('selectorPersonalAppCreate'),
				enableDepartments: true,
			});

			SecurityPage.addToSectionHelper(personalAppCreateSelector, settingsSection);
		}

		return settingsSection;
	}

	#buildVibecodePermissionSourceSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionVibecodePermissionSource') || !this.hasValue('switcherVibecodePermissionSource'))
		{
			return;
		}

		const vibecodeSection = new Section(this.getValue('sectionVibecodePermissionSource'));

		const settingsSection = new SettingsSection({
			section: vibecodeSection,
			parent: this,
		});

		const permissionSourceChecker = new Checker(this.getValue('switcherVibecodePermissionSource'));
		SecurityPage.addToSectionHelper(permissionSourceChecker, settingsSection);

		return settingsSection;
	}

	#buildAccessIPSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionAccessIp'))
		{
			return;
		}
		const accessIpSection = new Section(this.getValue('sectionAccessIp'));

		const section = new SettingsSection({
			section: accessIpSection,
			parent: this,
		});

		const descriptionRow = new Row({
			content: this.#getIpAccessDescription().getContainer(),
		});
		new SettingsRow({
			row: descriptionRow,
			parent: section,
		});

		let fieldsCount = 0;
		if (this.hasValue('IP_ACCESS_RIGHTS'))
		{
			for (const ipUsersList of this.getValue('IP_ACCESS_RIGHTS'))
			{
				fieldsCount++;
				new SettingsRow({
					parent: section,
					child: this.#getUserSelectorRow(ipUsersList),
				});
				new SettingsRow({
					parent: section,
					child: this.#getAccessIpRow(ipUsersList),
				});
			}
		}

		if (fieldsCount === 0)
		{
			fieldsCount++;
			new SettingsRow({
				parent: section,
				child: this.#getEmptyUserSelectorRow(fieldsCount),
			});
			new SettingsRow({
				parent: section,
				child: this.#getEmptyAccessIpRow(fieldsCount),
			});
		}

		const onclickAddField = () => {
			if (this.getValue('IP_ACCESS_RIGHTS_ENABLED'))
			{
				fieldsCount++;

				const emptyUserSelectorRow = new Row({
					content: this.#getEmptyUserSelectorRow(fieldsCount).render(),
				});
				Dom.insertBefore(emptyUserSelectorRow.render(), additionalUsersAccessIpButton.parentElement);

				const emptyAccessIpRow = new Row({
					content: this.#getEmptyAccessIpRow(fieldsCount).render(),
				});
				Dom.insertBefore(emptyAccessIpRow.render(), additionalUsersAccessIpButton.parentElement);
			}
			else
			{
				BX.UI.InfoHelper.show('limit_admin_ip');
			}
		};

		const additionalUsersAccessIpButton = Tag.render`
			<div class="ui-text-right">
				<a class="ui-section__link" href="javascript:void(0)" onclick="${onclickAddField}">
					${Loc.getMessage('INTRANET_SETTINGS_ADDITIONAL_USER_ACCESS_IP')}
				</a>
			</div>
		`;

		new SettingsRow({
			row: new Row({
				content: additionalUsersAccessIpButton,
			}),
			parent: section,
		});

		return section;
	}

	#decodeIpAccessUserSelectorValue(value: string): {type: ?string, id: ?string}
	{
		if (value === 'AU' || value === 'UA')
		{
			return {
				type: 'AU',
				id: '',
			};
		}

		const arr = value.match(/^(U|DR|D)(\d+)/);

		if (!Type.isArray(arr))
		{
			return {
				type: null,
				id: null,
			};
		}

		return {
			type: arr[1],
			id: arr[2],
		};
	}

	#createIpAccessUserSelector(params): UserSelector
	{
		return new UserSelector({
			enableDepartments: true,
			encodeValue: (value) => {
				if (!Type.isNil(value.id))
				{
					return value.id === 'all-users' ? 'AU' : value.type + value.id.toString().split(':')[0];
				}

				return null;
			},
			decodeValue: this.#decodeIpAccessUserSelectorValue,
			...params,
		});
	}

	#getEmptyUserSelectorRow(fieldNumber): SettingsRow
	{
		const userSelector = this.#createIpAccessUserSelector({
			inputName: `SECURITY_IP_ACCESS_${fieldNumber}_USERS[]`,
			label: Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_SELECT_USER_ACCESS_IP'),
			isEnable: this.getValue('IP_ACCESS_RIGHTS_ENABLED'),
			helpMessageProvider: this.helpMessageProviderFactory(Loc.getMessage('INTRANET_SETTINGS_FIELD_HELP_MESSAGE_PRO')),
		});

		return new SettingsField({
			fieldView: userSelector,
		});
	}

	#getEmptyAccessIpRow(fieldNumber): SettingsRow
	{
		const inputName = `SECURITY_IP_ACCESS_${fieldNumber}_IP`;
		const accessIp = new TextInput({
			inputName,
			label: this.getValue('IP_ACCESS_RIGHTS_ENABLED_LABEL') ?? Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_SELECT_ACCEPTED_IP'),
			isEnable: this.getValue('IP_ACCESS_RIGHTS_ENABLED'),
			helpMessageProvider: this.helpMessageProviderFactory(Loc.getMessage('INTRANET_SETTINGS_FIELD_HELP_MESSAGE_PRO')),
		});

		return new SettingsField({
			fieldView: accessIp,
		});
	}

	#getUserSelectorRow(ipUsersList): SettingsRow
	{
		const userSelector = this.#createIpAccessUserSelector({
			inputName: `SECURITY_IP_ACCESS_${ipUsersList.fieldNumber}_USERS[]`,
			label: this.getValue('IP_ACCESS_RIGHTS_ENABLED_LABEL') ?? Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_SELECT_USER_ACCESS_IP'),
			values: Object.values(ipUsersList.users),
		});

		return new SettingsField({
			fieldView: userSelector,
		});
	}

	#getAccessIpRow(ipUsersList): SettingsRow
	{
		const inputName = `SECURITY_IP_ACCESS_${ipUsersList.fieldNumber}_IP`;
		const accessIp = new TextInput({
			inputName,
			label: Loc.getMessage('INTRANET_SETTINGS_FIELD_LABEL_SELECT_ACCEPTED_IP'),
			value: ipUsersList.ip,
		});

		return new SettingsField({
			fieldView: accessIp,
		});
	}

	#getIpAccessDescription(): BX.UI.Alert
	{
		return new BX.UI.Alert({
			text: `
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_IP_ACCESS', {'#ARTICLE_CODE#': 'redirect=detail&code=17300230'})}
				<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=17300230')">
					${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
				</a>
			`,
			inline: true,
			size: BX.UI.Alert.Size.SMALL,
			color: BX.UI.Alert.Color.PRIMARY,
			animated: true,
		});
	}

	#buildPasswordRecoverySection(): ?SettingsSection
	{
		return new Section({
			title: Loc.getMessage('INTRANET_SETTINGS_SECTION_TITLE_PASSWORD_RECOVERY'),
			titleIconClasses: 'ui-icon-set',
			isOpen: false,
			canCollapse: false,
		});
	}

	#buildDevicesHistorySection(): ?SettingsSection
	{
		if (!this.hasValue('sectionHistory'))
		{
			return;
		}

		const devicesHistorySection = new Section(this.getValue('sectionHistory'));

		const settingsSection = new SettingsSection({
			section: devicesHistorySection,
			parent: this,
		});

		const devicesHistoryDescription = new BX.UI.Alert({
			text: `
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_DEVICE_HISTORY')}
				<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=16623484')">
					${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
				</a>
			`,
			inline: true,
			size: BX.UI.Alert.Size.SMALL,
			color: BX.UI.Alert.Color.PRIMARY,
			animated: true,
		})

		const descriptionRow = new Row({
			content: devicesHistoryDescription.getContainer(),
		});
		new SettingsRow({
			row: descriptionRow,
			parent: settingsSection,
		});

		if (this.hasValue('DEVICE_HISTORY_SETTINGS'))
		{
			const messageNode = Tag.render`<span>${Loc.getMessage(
				'INTRANET_SETTINGS_FIELD_HELP_MESSAGE_ENT', { '#TARIFF#': 'ent250' }
			)}</span>`;
			const cleanupDaysField = new Selector({
				label: this.getValue('DEVICE_HISTORY_SETTINGS').label,
				name: this.getValue('DEVICE_HISTORY_SETTINGS').name,
				items: this.getValue('DEVICE_HISTORY_SETTINGS').values,
				current: this.getValue('DEVICE_HISTORY_SETTINGS').current,
				isEnable: this.getValue('DEVICE_HISTORY_SETTINGS').isEnable,
				bannerCode: 'limit_office_login_history',
				helpMessageProvider: this.helpMessageProviderFactory(messageNode),
			});
			if (!this.getValue('DEVICE_HISTORY_SETTINGS').isEnable)
			{
				Event.bind(
					cleanupDaysField.getInputNode(),
					'click',
					() =>
					{
						this.getAnalytic()?.addEventOpenHint(this.getValue('DEVICE_HISTORY_SETTINGS').name);
					}
				);
				Event.bind(
					messageNode.querySelector('a'),
					'click',
					() => this.getAnalytic()?.addEventOpenTariffSelector(this.getValue('DEVICE_HISTORY_SETTINGS').name)
				);
			}

			SecurityPage.addToSectionHelper(cleanupDaysField, settingsSection);
		}

		const goToUserListButton = Tag.render`
			<div class="ui-text-right">
				<a class="ui-section__link" href="/company/" target="_blank">
					${Loc.getMessage('INTRANET_SETTINGS_GO_TO_USER_LIST_LINK')}
				</a>
			</div>
		`;

		new SettingsRow({
			row: new Row({
				content: goToUserListButton,
			}),
			parent: settingsSection,
		});

		return settingsSection;
	}

	#buildEventLogSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionEventLog'))
		{
			return;
		}
		const eventLogSection = new Section(this.getValue('sectionEventLog'));

		const settingsSection = new SettingsSection({
			section: eventLogSection,
			parent: this,
		});

		const eventLogDescription = new BX.UI.Alert({
			text: `
				${Loc.getMessage('INTRANET_SETTINGS_SECTION_SECURITY_DESCRIPTION_EVENT_LOG')}
				<a class="ui-section__link" onclick="top.BX.Helper.show('redirect=detail&code=17296266')">
					${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
				</a>
			`,
			inline: true,
			size: BX.UI.Alert.Size.SMALL,
			color: BX.UI.Alert.Color.PRIMARY,
			animated: true,
		})

		const descriptionRow = new Row({
			content: eventLogDescription.getContainer(),
		});
		new SettingsRow({
			row: descriptionRow,
			parent: settingsSection,
		});

		const goToUserListButton = this.hasValue('EVENT_LOG')
			? Tag.render`
				<div class="ui-text-right">
					<a class="ui-section__link" href="${this.getValue('EVENT_LOG')}" target="_blank">
						${Loc.getMessage('INTRANET_SETTINGS_GO_TO_EVENT_LOG_LINK')}
					</a>
				</div>
			`
			: Tag.render`
				<div class="ui-text-right">
					<a class="ui-section__link" href="javascript:void(0)" onclick="BX.UI.InfoHelper.show('limit_office_login_log')">
						${Loc.getMessage('INTRANET_SETTINGS_GO_TO_EVENT_LOG_LINK')}
					</a>
				</div>
			`;

		new SettingsRow({
			row: new Row({
				content: goToUserListButton,
			}),
			parent: settingsSection,
		});

		return settingsSection;
	}

	#buildBlackListSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionBlackList'))
		{
			return;
		}
		let params = this.getValue('sectionBlackList');
		params['singleLink'] = {
			href: '/settings/configs/mail_blacklist.php',
		};

		return new Section(params);
	}

	#buildDataLeakProtectionSection(): ?SettingsSection
	{
		if (!this.hasValue('sectionDataLeakProtection'))
		{
			return;
		}

		const mobileAppSection = new Section(this.getValue('sectionDataLeakProtection'));

		const settingsSection = new SettingsSection({
			section: mobileAppSection,
			parent: this,
		});

		if (this.hasValue('switcherDisableScreenshot'))
		{
			const disableCopyScreenshotChecker = new Checker(this.getValue('switcherDisableScreenshot'));
			const disableCopyScreenshotSelector = FieldFactory.createUserSelector({
				...this.getValue('selectorDisableScreenshot'),
				enableDepartments: true,
			});

			SecurityPage.addToSectionCheckerHelper(
				disableCopyScreenshotChecker,
				[disableCopyScreenshotSelector],
				settingsSection
			);
		}

		if (this.hasValue('switcherDisableCopy'))
		{
			const disableCopyCopyChecker = new Checker(this.getValue('switcherDisableCopy'));
			const disableCopyCopySelector = FieldFactory.createUserSelector({
				...this.getValue('selectorDisableCopy'),
				enableDepartments: true,
			});

			SecurityPage.addToSectionCheckerHelper(
				disableCopyCopyChecker,
				[disableCopyCopySelector],
				settingsSection
			);
		}

		if (this.hasValue('isAutoDeleteMessagesEnabled'))
		{
			const allowAutoDeleteField = new Checker(this.getValue('isAutoDeleteMessagesEnabled'));
			SecurityPage.addToSectionHelper(allowAutoDeleteField, settingsSection);
		}

		if (this.hasValue('isWaterMarksEnabled'))
		{
			const allowAutoDeleteField = new Checker(this.getValue('isWaterMarksEnabled'));
			SecurityPage.addToSectionHelper(allowAutoDeleteField, settingsSection);
		}

		const sectionRows = settingsSection.getChildrenElements();
		const lastRow = sectionRows[sectionRows.length - 1];
		const lastRowChildren = lastRow ? lastRow.getChildrenElements() : [];
		const lastChildRow = lastRowChildren[lastRowChildren.length - 1];
		if (lastChildRow instanceof SettingsRow && lastChildRow.getRowView() instanceof SeparatorRow)
		{
			lastRow.removeChild(lastChildRow);
		}

		return settingsSection;
	}
}
