(function(){
	'use strict';

	if (BX.SalecenterPaySystem)
		return;

	BX.SalecenterPaySystem = {
		init: function (parameters) {
			this.slider = null;
			this.paySystemHandler = parameters.paySystemHandler;
			this.paySystemMode = parameters.paySystemMode;
			this.paySystemId = parameters.paySystemId;
			this.containerNode = BX(parameters.containerId);
			this.buttonSaveNode = BX(parameters.buttonSaveId);
			this.formId = parameters.formId;
			this.auth = parameters.auth;
			this.errorMessageNode = BX(parameters.errorMessageId);
			this.paySystemFormData = [];
			this.checkedAuthStatus = false;
			this.settingsFormLinkNameCodeMap = parameters.settingsFormLinkNameCodeMap;
			this.handlerClassName = parameters.handlerClassName;
			this.isExistsSettings = parameters.isExistsSettings;
			this.isExistsOnlyCommonSettings = parameters.isExistsOnlyCommonSettings;
			this.settingsMenu = null;
			this.settingsMenuNode = BX(parameters.settingsMenuId);
			this.buttonPanelId = parameters.buttonPanelId;
			this.myCompanyList = parameters.myCompanyList;
			this.selectedCompanyId = parameters.selectedCompanyId;
			this.hasChangesMyCompanyList = false;

			this.uiNodes = {
				'name': this.containerNode.querySelector('[data-bx-salescenter-auth-name]'),
				'link': this.containerNode.querySelector('[data-bx-salescenter-auth-link]'),
				'logout': this.containerNode.querySelector('[data-bx-salescenter-auth-logout]')
			};

			if (parameters.isInitBusinessConnectComponents && !this.auth.PROFILE)
			{
				this.initBusinessConnectComponents();
			}

			if (this.isSberB2b())
			{
				this.initSberB2b();
			}

			this.initExpertMenu();
			this.showBlockByAuth();
			this.bindEvents();

			if (this.isSberB2b() && this.auth.ERROR)
			{
				this.showSberB2bConnectionError(this.refreshSberB2bProfileAction.bind(this));
			}

			var adminSidePanel = top.BX.adminSidePanel || BX.adminSidePanel;
			if (adminSidePanel)
			{
				if (!top.window["adminSidePanel"] || !BX.is_subclass_of(top.window["adminSidePanel"], adminSidePanel))
				{
					top.window["adminSidePanel"] = new adminSidePanel({
						publicMode: true
					});
				}
			}
		},

		bindEvents: function()
		{
			BX.bind(BX('bx-salescenter-add-button'), 'click', BX.proxy(this.openSlider, this));
			BX.bind(BX('bx-salescenter-connect-button'), 'click', BX.proxy(this.openPopup, this));
			BX.bind(BX('LOGOTIP'), 'bxchange', BX.proxy(this.showLogotip, this));
			BX.bind(this.buttonSaveNode, 'click', BX.proxy(this.savePaySystemAction, this));
			BX.bind(this.uiNodes.logout, 'click', BX.proxy(this.logoutAction, this));

			BX.addCustomEvent(window, 'seo-client-auth-result', BX.proxy(this.checkAuthStatusAction, this));
			BX.addCustomEvent('onPopupOpen', BX.proxy(this.onPopupOpenHandler, this));

			BX.addCustomEvent("SidePanel.Slider:onLoad", BX.proxy(this.onLoadSlider, this));
			BX.addCustomEvent("SidePanel.Slider:onClose", BX.proxy(this.onCloseSlider, this));

			BX.addCustomEvent("SidePanel.Slider:onMessage", BX.proxy(this.onMessageSlider, this));

			BX.addCustomEvent("BX.Sale.PaySystem.Registration.Robokassa:onAddSettings", BX.proxy(this.onAddSettings, this));
		},

		initExpertMenu()
		{
			var self = this;

			this.settingsMenu = new BX.Main.Menu({
				bindElement: this.settingsMenuNode,
				angle: true,
				offsetLeft: 20,
				closeByEsc: true,
				items: [],
				events: {
					onShow: () => this.setSettingsMenuExpanded(true),
					onClose: () => {
						this.setSettingsMenuExpanded(false);
						this.restoreSettingsMenuFocus();
					},
				},
			});

			this.settingsMenu.addMenuItem({
				text: BX.message('SALESCENTER_SP_PAY_SYSTEM_EXPERT_SETTINGS'),
				onclick: function () {
					self.settingsMenu.close();
					self.openSlider();
				}.bind(this)
			});
			if (this.paySystemId > 0)
			{
				this.settingsMenu.addMenuItem({
					text: BX.message('SALESCENTER_SP_PAY_SYSTEM_DELETE'),
					onclick: function (event) {
						self.settingsMenu.close();
						self.remove(event);
					}.bind(this)
				});
			}

			if (this.isExistsOnlyCommonSettings)
			{
				this.addLogoutMenuItem();
			}
		},

		initBusinessConnectComponents()
		{
			this.uiNodes.businessAlert = BX('bx-salescenter-business-alert-block');
			this.uiNodes.companyInfoNode = BX('bx-salescenter-business-company-info');
			this.uiNodes.companyEmpty = BX('bx-salescenter-business-company-empty');
			this.uiNodes.companyNode = {
				titleNode: this.uiNodes.companyInfoNode.querySelector('.salescenter-paysystem-business-company-name'),
				detailsNode: this.uiNodes.companyInfoNode.querySelector('.salescenter-paysystem-business-company-details'),
			};

			BX.bind(this.uiNodes.companyInfoNode, 'click', BX.proxy(this.openCompanySelectorDialog, this));
			BX.bind(BX('bx-salescenter-business-connect-button'), 'click', BX.proxy(this.openBusinessPopup, this));
			BX.bind(BX('bx-salescenter-business-company-create-button'), 'click', BX.proxy(this.openCompanyCreateSlider, this));
			BX.bind(BX('bx-salescenter-business-company-edit-button'), 'click', BX.proxy(this.openCompanyEditSlider, this));
			BX.bind(BX('bx-salescenter-business-company-fill-button'), 'click', BX.proxy(this.openCompanyEditSlider, this));

			this.companySelectorDialog = new BX.UI.EntitySelector.Dialog({
				targetNode: this.uiNodes.companyInfoNode,
				height: 250,
				dropdownMode: true,
				multiple: false,
				focusOnFirst: false,
				showAvatars: true,
				footer: this.getCompanySelectorFooter(),
				events: {
					'Item:onSelect': (event) => {
						const { item } = event.getData();

						if (!item || !item.id || item.id < 0)
						{
							return;
						}

						this.selectedCompanyId = item.id;
						this.refreshBusinessConnectComponents();
					},
				},
			});

			this.refreshCompanySelectorItems();
			this.refreshBusinessConnectComponents();
		},

		refreshCompanySelectorItems()
		{
			if (!this.companySelectorDialog)
			{
				return;
			}

			if (this.companySelectorDialog.getItems().length > 0)
			{
				this.companySelectorDialog.removeItems();
			}

			Object.keys(this.myCompanyList).forEach((myCompanyId) => {
				const companyInfo = this.myCompanyList[myCompanyId];
				this.companySelectorDialog.addItem({
					id: companyInfo.ID,
					entityId: 'company',
					title: companyInfo.TITLE,
					subtitle: companyInfo.LABEL.DETAILS,
					tabs: 'recents',
					selected: companyInfo.ID === this.selectedCompanyId,
					deselectable: false,
					avatar: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIHZpZXdCb3g9IjAgMCAzNiAzNiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiByeD0iMTgiIGZpbGw9IiMyRkM2RjYiLz4KPHBhdGggZmlsbC1ydWxlPSJldmVub2RkIiBjbGlwLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0yMC45OTk4IDIyLjgyNDRWMTYuNTkyOEMyMC45OTk4IDE2LjU0MzggMjEuMDA1OCAxNi40OTQ5IDIxLjAxNzcgMTYuNDQ3M0MyMS4wOTggMTYuMTI1OCAyMS40MjM4IDE1LjkzMDQgMjEuNzQ1MyAxNi4wMTA3TDI0LjU0NTMgMTYuNzEwN0MyNC44MTI0IDE2Ljc3NzUgMjQuOTk5OCAxNy4wMTc1IDI0Ljk5OTggMTcuMjkyOFYyMi44MjQ0SDI1Ljk5OThWMjQuODI0NEg5Ljk5OTc2VjIyLjgyNDRIMTAuOTk5OFYxMy4xMzc2QzEwLjk5OTggMTIuNjQ3MyAxMS4zNTUzIDEyLjIyOTIgMTEuODM5MyAxMi4xNTA2TDE4LjgzOTMgMTEuMDEzQzE4Ljg5MjQgMTEuMDA0MyAxOC45NDYgMTEgMTguOTk5OCAxMUMxOS41NTIgMTEgMTkuOTk5OCAxMS40NDc3IDE5Ljk5OTggMTJWMjIuODI0NEgyMC45OTk4Wk0xMy45OTk4IDIyLjgyNDRIMTYuOTk5OFYxOS44MjQ0SDEzLjk5OThWMjIuODI0NFpNMjMuOTk5OCAxOUgyMS45OTk4VjIxSDIzLjk5OThWMTlaTTE3Ljk5OTggMTMuODI0NEgxNS45OTk4VjE1LjgyNDRIMTcuOTk5OFYxMy44MjQ0Wk0xNC45OTk4IDEzLjgyNDRIMTIuOTk5OFYxNS44MjQ0SDE0Ljk5OThWMTMuODI0NFpNMTcuOTk5OCAxNi44MjQ0SDE1Ljk5OThWMTguODI0NEgxNy45OTk4VjE2LjgyNDRaTTE0Ljk5OTggMTYuODI0NEgxMi45OTk4VjE4LjgyNDRIMTQuOTk5OFYxNi44MjQ0WiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+Cg==',
					avatarOptions: {
						bgSize: '35px',
					},
				});
			});
		},

		getCompanySelectorFooter()
		{
			const footer = BX.Tag.render`<span class="ui-selector-footer-link ui-selector-footer-link-add">${BX.Loc.getMessage('SALESCENTER_SP_CONNECT_CREATE_COMPANY')}</span>`;

			BX.bind(footer, 'click', BX.proxy(this.openCompanyCreateSlider, this));

			return footer;
		},

		refreshBusinessConnectComponents()
		{
			const isSelectorShow = (
				this.selectedCompanyId > 0
				&& Object.keys(this.myCompanyList).length > 0
			);

			this.displayBlock(
				'data-bx-salescenter-company-list',
				isSelectorShow ? 'selector' : 'empty',
				'flex',
			);

			if (this.companySelectorDialog && this.hasChangesMyCompanyList)
			{
				this.hasChangesMyCompanyList = false;
				this.refreshCompanySelectorItems();
			}

			const selectedCompany = this.myCompanyList[this.selectedCompanyId];

			if (selectedCompany)
			{
				const titleNode = this.uiNodes.companyNode.titleNode;
				const detailsNode = this.uiNodes.companyNode.detailsNode;

				if (titleNode.innerText !== selectedCompany.TITLE)
				{
					titleNode.innerText = selectedCompany.TITLE;
					titleNode.setAttribute('title', selectedCompany.TITLE);
				}

				if (detailsNode.innerText !== selectedCompany.LABEL.DETAILS)
				{
					detailsNode.innerText = selectedCompany.LABEL.DETAILS;
				}
			}

			if (selectedCompany && selectedCompany.IS_DETAILS_COMPLETE)
			{
				this.hideAlert();
				this.displayBlock('data-bx-salescenter-action', 'edit');
				this.setBusinessConnectButtonDisabled(false);
			}
			else
			{
				if (selectedCompany && selectedCompany.LABEL.ALERT)
				{
					this.displayAlert(selectedCompany.LABEL.ALERT);
				}

				this.displayBlock('data-bx-salescenter-action', 'fill');
				this.setBusinessConnectButtonDisabled(true);
			}
		},

		setBusinessConnectButtonDisabled(isDisabled)
		{
			const button = BX('bx-salescenter-business-connect-button');
			if (!button)
			{
				return;
			}

			if (isDisabled)
			{
				BX.addClass(button, 'ui-btn-disabled');
				button.setAttribute('aria-disabled', 'true');
			}
			else
			{
				BX.removeClass(button, 'ui-btn-disabled');
				button.removeAttribute('aria-disabled');
			}
		},

		addLogoutMenuItem()
		{
			var self = this;
			this.settingsMenu.addMenuItem({
				id: 'logoutMenuItem',
				text: BX.message('SALESCENTER_SP_PAY_SYSTEM_SETTINGS_LOGOUT'),
				onclick: function () {
					self.settingsMenu.close();
					self.logoutFromSettings();
				}.bind(this)
			});
		},

		removeLogoutMenuItem()
		{
			this.settingsMenu.removeMenuItem('logoutMenuItem');
		},

		setSettingsMenuExpanded(isExpanded)
		{
			if (this.settingsMenuNode)
			{
				this.settingsMenuNode.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
			}
		},

		restoreSettingsMenuFocus()
		{
			var active = document.activeElement;
			var popupContainer = this.settingsMenu.getPopupWindow().getPopupContainer();
			var isFocusLost = !active || active === document.body || (popupContainer && popupContainer.contains(active));
			if (isFocusLost && this.settingsMenuNode)
			{
				this.settingsMenuNode.focus();
			}
		},

		showExpertSettingsMenu(e)
		{
			e.preventDefault();
			this.settingsMenu.show();
		},

		onLoadSlider: function(sidePanelManager)
		{
			this.slider = sidePanelManager.slider;
			top.BX.addCustomEvent("AdminSidePanel:onSendRequest", BX.proxy(this.onSendAdminSidePanelRequest.bind(this, this.slider)));
			var innerDoc = this.getSliderDocument(this.slider);
			this.formData = this.getAllFormDataJson(innerDoc);
		},

		onCloseSlider: function(sidePanelManager)
		{
			this.onCloseSliderPopup(sidePanelManager);
		},

		openPopup: function(e)
		{
			var popupWindow;
			if (this.auth && this.auth.URL)
			{
				popupWindow = BX.util.popup(this.auth.URL, 800, 600);
				if (popupWindow)
				{
					BX.onCustomEvent('onPopupOpen', [popupWindow]);
				}
			}
		},

		openCompanySelectorDialog: function(e)
		{
			this.companySelectorDialog.show();
		},

		openCompanyEditSlider: function(e)
		{
			let companyId = 0;

			if (this.auth.HAS_AUTH && this.auth.PROFILE)
			{
				companyId = this.auth.PROFILE.ID;
			}
			else if (this.selectedCompanyId > 0)
			{
				companyId = this.selectedCompanyId;
			}

			this.openCompanySlider(companyId, { init_mode: 'edit' }, false);
		},

		openCompanyCreateSlider: function(e)
		{
			this.openCompanySlider(0, { mycompany: 'Y' }, true);
		},

		openCompanySlider(companyId, urlParams, isNewCompany)
		{
			let url = `/crm/company/details/${companyId}/`;
			url = BX.Uri.addParam(url, urlParams);

			BX.SidePanel.Instance.open(
				url,
				{
					events: {
						onCloseComplete: (event) => {
							BX.SidePanel.Instance.destroy(url);

							const loader = new BX.Loader({
								size: 30,
								target: Object.keys(this.myCompanyList).length > 0
									? this.uiNodes.companyInfoNode
									: this.uiNodes.companyEmpty,
								mode: 'inline',
							});

							loader.show();

							this.companySelectorDialog.hide();
							BX.unbind(this.uiNodes.companyInfoNode, 'click', BX.proxy(this.openCompanySelectorDialog, this));

							BX.ajax.runComponentAction(
								'bitrix:salescenter.paysystem',
								'getMyCompanyList',
								{
									mode: 'class',
								},
							).then(
								(response) => {
									this.myCompanyList = response.data.myCompanyList ?? {};

									if (isNewCompany)
									{
										const newCompanyId = this.extractIdFromUrl(event.slider.url);
										if (newCompanyId && newCompanyId > 0)
										{
											this.selectedCompanyId = newCompanyId;
										}
									}

									if (
										this.selectedCompanyId === 0
										|| !this.myCompanyList[this.selectedCompanyId]
									)
									{
										this.selectedCompanyId = response.data.selectedCompanyId ?? 0;
									}

									this.hasChangesMyCompanyList = true;

									loader.destroy();
									BX.bind(this.uiNodes.companyInfoNode, 'click', BX.proxy(this.openCompanySelectorDialog, this));

									this.refreshBusinessConnectComponents();
								},
								(response) => {
									this.showErrorPopup(response.errors);
									loader.destroy();
									BX.bind(this.uiNodes.companyInfoNode, 'click', BX.proxy(this.openCompanySelectorDialog, this));
								},
							);
						},
					},
				},
			);
		},

		extractIdFromUrl(url) {
			const parts = url.split('/');

			const id = parts.filter((part) => part !== '').pop() ?? 0;

			return parseInt(id, 10);
		},

		openBusinessPopup: function()
		{
			if (BX.hasClass(BX('bx-salescenter-business-connect-button'), 'ui-btn-disabled'))
			{
				return;
			}

			if (this.auth && this.auth.URL)
			{
				const selectedCompanyId = this.selectedCompanyId;

				if (!selectedCompanyId || selectedCompanyId < 0)
				{
					BX.UI.Dialogs.MessageBox.alert(
						BX.Loc.getMessage('SALESCENTER_SP_CONNECT_COMPANY_BAD_SELECTION'),
					);

					return;
				}

				if (!this.myCompanyList || !this.myCompanyList[selectedCompanyId])
				{
					BX.UI.Dialogs.MessageBox.alert(
						BX.Loc.getMessage('SALESCENTER_SP_CONNECT_COMPANY_DOESNT_EXIST'),
					);

					return;
				}

				const selectedCompany = this.myCompanyList[selectedCompanyId];

				if (!selectedCompany.IS_DETAILS_COMPLETE)
				{
					BX.UI.Dialogs.MessageBox.alert(
						BX.Loc.getMessage('SALESCENTER_SP_CONNECT_COMPANY_EMPTY_DETAILS'),
					);

					return;
				}

				if (selectedCompany.URL_PARAMETERS)
				{
					this.auth.URL = BX.Uri.addParam(this.auth.URL, { urlParameters: selectedCompany.URL_PARAMETERS });
				}

				this.auth.selectedCompany = selectedCompanyId;

				this.openPopup();
			}
		},

		onPopupOpenHandler: function(popupWindow)
		{
			var self = this,
				timer = setInterval(function() {
					if(popupWindow.closed) {
						clearInterval(timer);
						if (self.checkedAuthStatus === false)
						{
							self.checkAuthStatusAction();
						}
					}
				}, 1000);
		},

		logoutAction: function()
		{
			let confirmationText = BX.Loc.getMessage('SALESCENTER_SP_LOGOUT_CONFIRMATION_TEXT');
			let confirmationTitle = BX.Loc.getMessage('SALESCENTER_SP_LOGOUT_CONFIRMATION_TITLE');

			if (this.auth.TYPE === 'tbankbusiness')
			{
				confirmationTitle = BX.Loc.getMessage('SALESCENTER_SP_TBANK_BUSINESS_LOGOUT_CONFIRMATION_TITLE');
				confirmationText = BX.Loc.getMessage('SALESCENTER_SP_TBANK_BUSINESS_LOGOUT_CONFIRMATION_TEXT');
			}
			else if (this.isSberB2b())
			{
				confirmationTitle = BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_LOGOUT_TITLE');
				confirmationText = BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_LOGOUT_TEXT');
			}

			BX.UI.Dialogs.MessageBox.confirm(
				confirmationText,
				confirmationTitle,
				(messageBox) => {
					messageBox.close();
					BX.ajax.runComponentAction(
						'bitrix:salescenter.paysystem',
						'logoutProfile',
						{
							mode: 'ajax',
							data: {
								type: this.auth.TYPE
							}
						}
					).then(
						function (response)
						{
							if (this.isSberB2b())
							{
								this.auth.HAS_AUTH = false;
								this.auth.PROFILE = false;
								this.auth.REAUTH_REQUIRED = false;
								this.auth.ERROR = false;
								this.hideSberB2bAuthError();
								this.syncSberB2bFormAfterDisconnect();
								this.refreshSberB2bAuthUrl();
								this.showSberB2bBlocks();

								return;
							}

							this.toggleLogoutBlock();
						}.bind(this),
						function (response)
						{
							this.showErrorPopup(response.errors);
						}.bind(this)
					);
				},
				BX.Loc.getMessage('SALESCENTER_SP_LOGOUT_CONFIRMATION_OK'),
				(messageBox) => messageBox.close(),
				BX.Loc.getMessage('SALESCENTER_SP_LOGOUT_CONFIRMATION_CANCEL'),
			);
		},

		checkAuthStatusAction: function(eventData)
		{
			// Closing the sign-in popup without a result event is a cancellation, not an error.
			if (!eventData)
			{
				return;
			}

			if (eventData)
			{
				eventData.reload = false;
			}

			this.checkedAuthStatus = true;

			const data = {
				type: this.auth.TYPE,
			};

			if (
				this.auth.selectedCompany
				&& this.auth.selectedCompany > 0
			)
			{
				data.selectedCompany = this.auth.selectedCompany;
			}

			BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'getProfileStatus',
				{
					mode: 'ajax',
					data,
				}
			).then(
				function(response)
				{
					if (this.isSberB2b())
					{
						this.onSberB2bAuthStatus(response.data);

						return;
					}

					this.toggleAuthBlock(response.data.profile);
				}.bind(this),
				function (response)
				{
					if (this.isSberB2b())
					{
						this.onSberB2bAuthStatus(null, response.errors);

						return;
					}

					this.showErrorPopup(response.errors);
				}.bind(this)
			);
		},

		toggleAuthBlock: function(profile)
		{
			if (profile)
			{
				this.setProfileData(profile);
				this.showBlock(['profile', 'settings', 'form']);
				BX.removeClass(BX(this.buttonPanelId), 'ui-button-panel-wrapper-hide');
			}
			else
			{
				this.showBlock(['settings', 'form']);
				BX.addClass(BX(this.buttonPanelId), 'ui-button-panel-wrapper-hide');
			}

			if(this.slider)
			{
				this.slider.reload();
			}
		},

		toggleLogoutBlock: function()
		{
			this.showBlock(['auth']);

			if(this.slider)
			{
				this.slider.reload();
			}
		},

		setProfileData: function(profile)
		{
			if (this.uiNodes.name && profile.NAME)
			{
				if (this.auth.TYPE === 'yookassa')
				{
					this.uiNodes.name.innerText = 'Shop ID ' + profile.NAME;
				}
				else
				{
					this.uiNodes.name.innerText = profile.NAME;
				}
			}

			if (this.uiNodes.link)
			{
				if (profile.LINK)
				{
					this.uiNodes.link.setAttribute('href', profile.LINK);
				}
				else
				{
					this.uiNodes.link.removeAttribute('href');
				}

				// The link is named by its text only; until the text is filled it stays out of the tab order.
				this.uiNodes.link.style.display = this.uiNodes.link.textContent.trim() === '' ? 'none' : '';
			}
		},

		showBlock: function (blockCodes)
		{
			blockCodes = BX.type.isArray(blockCodes) ? blockCodes : [blockCodes];
			var attributeBlock = 'data-bx-salescenter-block';
			var blockNodes = this.containerNode.querySelectorAll('[' + attributeBlock + ']');
			blockNodes = BX.convert.nodeListToArray(blockNodes);
			blockNodes.forEach(function (blockNode) {
				var code = blockNode.getAttribute(attributeBlock);
				var isShow = BX.util.in_array(code, blockCodes);
				blockNode.style.display = isShow ? 'block' : 'none';
			}, this);
		},

		displayAlert(message)
		{
			const alertNode = this.uiNodes.businessAlert;
			BX.Dom.style(alertNode, 'display', 'block');
			alertNode.querySelector('.ui-label-inner').innerText = message;
		},

		hideAlert()
		{
			const alertNode = this.uiNodes.businessAlert;
			BX.Dom.style(alertNode, 'display', 'none');
		},

		displayBlock(attributeBlock, rawBlockCodes, blockStyle = 'block')
		{
			const blockCodes = BX.type.isArray(rawBlockCodes) ? rawBlockCodes : [rawBlockCodes];
			let blockNodes = this.containerNode.querySelectorAll(`[${attributeBlock}]`);
			blockNodes = BX.convert.nodeListToArray(blockNodes);
			blockNodes.forEach((blockNode) => {
				const code = blockNode.getAttribute(attributeBlock);
				const isShow = BX.util.in_array(code, blockCodes);
				BX.Dom.style(blockNode, 'display', isShow ? blockStyle : 'none');
			});
		},

		showBlockByAuth: function()
		{
			if (this.isSberB2b())
			{
				this.showSberB2bBlocks();

				return;
			}

			if (this.auth.HAS_AUTH)
			{
				this.setProfileData(this.auth.PROFILE);
				if (this.auth.PROFILE)
				{
					this.showBlock(['profile', 'settings', 'form']);
				}
				else
				{
					this.showBlock(['profile']);
				}
			}
			else
			{
				if (this.auth.PROFILE)
				{
					this.setProfileData(this.auth.PROFILE);
					this.showBlock(['profile', 'settings', 'form']);
				}
				else
				{
					if (this.auth.CAN_AUTH)
					{
						this.showBlock(['auth']);
					}
					else
					{
						this.showBlock(['settings', 'form']);
					}
				}
			}
		},

		sberB2bAccountFieldName: 'SBERB2B_ACCOUNT',

		isSberB2b()
		{
			return Boolean(this.auth) && this.auth.TYPE === 'sberb2b';
		},

		initSberB2b()
		{
			this.sberB2bNodes = {
				authButton: BX('bx-salescenter-sberb2b-auth-button'),
				authError: BX('bx-salescenter-sberb2b-auth-error'),
				reauth: BX('bx-salescenter-sberb2b-reauth'),
				reauthDisconnectButton: BX('bx-salescenter-sberb2b-reauth-disconnect-button'),
				accountError: BX('bx-salescenter-sberb2b-account-error'),
				companyName: BX('bx-salescenter-sberb2b-company-name'),
				companyDetails: BX('bx-salescenter-sberb2b-company-details'),
				accountContainer: BX('bx-salescenter-sberb2b-account-container'),
				accountList: BX('bx-salescenter-sberb2b-account'),
				accountEmpty: BX('bx-salescenter-sberb2b-account-empty'),
			};

			BX.bind(this.sberB2bNodes.authButton, 'click', this.openSberB2bPopup.bind(this));
			BX.bind(this.sberB2bNodes.reauthDisconnectButton, 'click', this.logoutAction.bind(this));
			BX.bind(this.sberB2bNodes.accountList, 'change', () => {
				this.refreshSberB2bAccountTiles();
				this.hideSberB2bAccountError();
			});
			BX.bind(this.sberB2bNodes.accountList, 'focusin', (event) => {
				const tile = this.getSberB2bAccountTile(event.target);
				if (tile && event.target.matches(':focus-visible'))
				{
					BX.addClass(tile, '--focused');
				}
			});
			BX.bind(this.sberB2bNodes.accountList, 'focusout', (event) => {
				const tile = this.getSberB2bAccountTile(event.target);
				if (tile)
				{
					BX.removeClass(tile, '--focused');
				}
			});
		},

		openSberB2bPopup()
		{
			this.hideSberB2bAuthError();
			this.checkedAuthStatus = false;
			this.openPopup();
		},

		onSberB2bAuthStatus(data, errors = [])
		{
			// The popup has returned and spent the one-time key of the sign-in link.
			this.refreshSberB2bAuthUrl();

			if (data && data.hasAuth && data.profile)
			{
				this.auth.HAS_AUTH = true;
				this.auth.PROFILE = data.profile;
				this.auth.REAUTH_REQUIRED = false;
				this.auth.ERROR = false;
				this.activateSberB2bPaySystem();
				this.showSberB2bBlocks();

				return;
			}

			// The sign-in result came without the organization profile: the connection is not completed,
			// the previous state of the slider stays.
			this.showSberB2bBlocks();

			const message = errors.length > 0
				? errors.map((error) => error.message).join(' ')
				: BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_AUTH_ERROR')
			;
			this.showSberB2bAuthError(message);
		},

		syncSberB2bFormAfterDisconnect()
		{
			// The disconnect switches the pay system off on the server; the hidden form must not keep the old state,
			// otherwise a new sign-in would not be seen as a change to save.
			const activeInput = BX('ACTIVE');
			if (this.paySystemId > 0 && activeInput && this.slider)
			{
				activeInput.checked = false;
				this.formData = this.getAllFormDataJson(this.getSliderDocument(this.slider));
			}
		},

		activateSberB2bPaySystem()
		{
			// The disconnect switches the pay system off; a new sign-in from its settings switches it on again.
			const activeInput = BX('ACTIVE');
			if (this.paySystemId > 0 && activeInput && !activeInput.checked)
			{
				activeInput.checked = true;
				this.change();
			}
		},

		refreshSberB2bAuthUrl()
		{
			BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'getSberB2bAuthUrl',
				{
					mode: 'ajax',
				},
			).then((response) => {
				if (response.data && BX.type.isNotEmptyString(response.data.authUrl))
				{
					this.auth.URL = response.data.authUrl;
				}
			}, () => {});
		},

		showSberB2bAuthError(message)
		{
			const errorNode = this.sberB2bNodes.authError;
			errorNode.querySelector('.ui-alert-message').textContent = message;
			BX.Dom.style(errorNode, 'display', 'block');
		},

		hideSberB2bAuthError()
		{
			BX.Dom.style(this.sberB2bNodes.authError, 'display', 'none');
		},

		showSberB2bAccountError(message)
		{
			const errorNode = this.sberB2bNodes.accountError;
			errorNode.querySelector('.ui-alert-message').textContent = message;
			BX.Dom.style(errorNode, 'display', 'block');
			BX.Dom.attr(this.sberB2bNodes.accountList, 'aria-invalid', 'true');
		},

		hideSberB2bAccountError()
		{
			const errorNode = this.sberB2bNodes.accountError;
			// The hidden alert is still referenced by aria-describedby, so the stale text must not remain.
			errorNode.querySelector('.ui-alert-message').textContent = '';
			BX.Dom.style(errorNode, 'display', 'none');
			BX.Dom.attr(this.sberB2bNodes.accountList, 'aria-invalid', null);
		},

		showSberB2bConnectionError(retryCallback)
		{
			BX.UI.Notification.Center.notify({
				content: BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_CONNECTION_ERROR'),
				autoHide: false,
				actions: [
					{
						title: BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_RETRY'),
						events: {
							click: (event, balloon) => {
								balloon.close();
								retryCallback();
							},
						},
					},
				],
			});
		},

		isSberB2bValidationError(errors)
		{
			const accountErrorCodes = ['SBERB2B_BAD_ACCOUNT', 'SBERB2B_ACCOUNT_REQUIRED'];

			return errors.some((error) => accountErrorCodes.includes(error.code));
		},

		showSberB2bAuthBlock(isReauthRequired)
		{
			const nodes = this.sberB2bNodes;

			BX.Dom.style(nodes.reauth, 'display', isReauthRequired ? 'block' : 'none');
			BX.Dom.style(nodes.reauthDisconnectButton, 'display', isReauthRequired ? '' : 'none');
			nodes.authButton.textContent = isReauthRequired
				? BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_REAUTH_BUTTON')
				: BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_AUTH_BUTTON')
			;

			// Hidden form fields are still submitted: the account list must not outlive the profile block.
			BX.Dom.clean(nodes.accountList);
			this.showBlock(['auth']);
			BX.addClass(BX(this.buttonPanelId), 'ui-button-panel-wrapper-hide');
		},

		showSberB2bBlocks()
		{
			const profile = this.auth.HAS_AUTH ? this.auth.PROFILE : null;
			const buttonPanelNode = BX(this.buttonPanelId);

			if (this.auth.HAS_AUTH && this.auth.REAUTH_REQUIRED)
			{
				this.showSberB2bAuthBlock(true);

				return;
			}

			if (!profile)
			{
				this.showSberB2bAuthBlock(false);

				return;
			}

			this.renderSberB2bProfile(profile);
			this.showBlock(['profile', 'settings', 'form']);

			// The account is saved together with the pay system, so a new one needs an account to choose from.
			// An existing pay system shows the panel by the form change handler, as for any other handler.
			if (this.paySystemId <= 0)
			{
				const hasAccounts = BX.type.isArray(profile.ACCOUNTS) && profile.ACCOUNTS.length > 0;
				if (hasAccounts)
				{
					BX.removeClass(buttonPanelNode, 'ui-button-panel-wrapper-hide');
				}
				else
				{
					BX.addClass(buttonPanelNode, 'ui-button-panel-wrapper-hide');
				}
			}
		},

		getSberB2bConnectedAccount(profile)
		{
			const selectedAccount = profile.SELECTED_ACCOUNT || '';
			const accounts = BX.type.isArray(profile.ACCOUNTS) ? profile.ACCOUNTS : [];
			const isAvailable = accounts.some((account) => account.NUMBER === selectedAccount);

			return isAvailable ? selectedAccount : '';
		},

		renderSberB2bProfile(profile)
		{
			const nodes = this.sberB2bNodes;
			const accounts = BX.type.isArray(profile.ACCOUNTS) ? profile.ACCOUNTS : [];
			const connectedAccount = this.getSberB2bConnectedAccount(profile);

			nodes.companyName.textContent = profile.TITLE || '';
			nodes.companyName.setAttribute('title', profile.TITLE || '');
			nodes.companyDetails.textContent = this.getSberB2bCompanyDetails(profile);

			// The only account of the organization is preselected for a new pay system: there is nothing else to choose.
			// An existing pay system is not preselected: the slider snapshots the rendered form as unchanged,
			// so a preselected account could not be saved there.
			const checkedAccount = this.paySystemId <= 0 && connectedAccount === '' && accounts.length === 1
				? String(accounts[0].NUMBER)
				: connectedAccount
			;

			BX.Dom.clean(nodes.accountList);
			accounts.forEach((account) => {
				const isChecked = account.NUMBER === checkedAccount;
				nodes.accountList.appendChild(this.createSberB2bAccountTile(account, isChecked));
			});

			const hasAccounts = accounts.length > 0;
			if (hasAccounts)
			{
				// Tells the save action that the list was shown: an unchecked list must not pass as "no change".
				nodes.accountList.appendChild(BX.create('input', {
					attrs: { type: 'hidden', name: 'SBERB2B_ACCOUNT_LIST', value: 'Y' },
				}));
			}
			BX.Dom.style(nodes.accountContainer, 'display', hasAccounts ? '' : 'none');
			BX.Dom.style(nodes.accountEmpty, 'display', hasAccounts ? 'none' : 'flex');
		},

		getSberB2bCompanyDetails(profile)
		{
			if (profile.INN && profile.KPP)
			{
				return BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_DETAILS_INN_KPP', {
					'#INN#': profile.INN,
					'#KPP#': profile.KPP,
				});
			}

			if (profile.INN)
			{
				return BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_DETAILS_INN', { '#INN#': profile.INN });
			}

			return '';
		},

		createSberB2bAccountTile(account, isChecked)
		{
			const bankName = BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_BANK_NAME');
			const inputAttrs = {
				type: 'radio',
				name: this.sberB2bAccountFieldName,
				value: account.NUMBER,
			};
			if (isChecked)
			{
				inputAttrs.checked = 'checked';
			}

			if (account.BIC)
			{
				inputAttrs['aria-label'] = BX.Loc.getMessage('SALESCENTER_SP_CONNECT_SBERB2B_ACCOUNT_TILE_ARIA', {
					'#BANK#': bankName,
					'#BIC#': account.BIC,
					'#NUMBER#': account.NUMBER,
				});
			}

			const lines = [
				this.createSberB2bAccountTileLine('SALESCENTER_SP_CONNECT_SBERB2B_ACCOUNT_BIC', '#BIC#', account.BIC),
				this.createSberB2bAccountTileLine(
					'SALESCENTER_SP_CONNECT_SBERB2B_ACCOUNT_NUMBER',
					'#NUMBER#',
					account.NUMBER,
				),
				this.createSberB2bAccountTileLine(
					'SALESCENTER_SP_CONNECT_SBERB2B_ACCOUNT_CORR',
					'#CORR#',
					account.CORR_NUMBER,
				),
			].filter(Boolean);

			return BX.create('label', {
				props: {
					className: isChecked
						? 'salescenter-paysystem-sberb2b-account-tile --selected'
						: 'salescenter-paysystem-sberb2b-account-tile',
				},
				children: [
					BX.create('input', {
						props: { className: 'salescenter-paysystem-sberb2b-account-tile__input' },
						attrs: inputAttrs,
					}),
					BX.create('span', {
						props: { className: 'salescenter-paysystem-sberb2b-account-tile__radio' },
						attrs: { 'aria-hidden': 'true' },
					}),
					BX.create('div', {
						props: { className: 'salescenter-paysystem-sberb2b-account-tile__info' },
						children: [
							BX.create('div', {
								props: { className: 'salescenter-paysystem-sberb2b-account-tile__title' },
								text: bankName,
							}),
							...lines,
						],
					}),
				],
			});
		},

		createSberB2bAccountTileLine(messageCode, placeholder, value)
		{
			if (!value)
			{
				return null;
			}

			return BX.create('div', {
				props: { className: 'salescenter-paysystem-sberb2b-account-tile__line' },
				text: BX.Loc.getMessage(messageCode, { [placeholder]: value }),
			});
		},

		getSberB2bAccountTile(node)
		{
			const isAccountInput = BX.type.isDomNode(node) && node.name === this.sberB2bAccountFieldName;

			return isAccountInput ? node.closest('.salescenter-paysystem-sberb2b-account-tile') : null;
		},

		refreshSberB2bAccountTiles()
		{
			const inputs = this.sberB2bNodes.accountList.querySelectorAll(
				'.salescenter-paysystem-sberb2b-account-tile__input',
			);
			inputs.forEach((input) => {
				const tile = this.getSberB2bAccountTile(input);
				if (input.checked)
				{
					BX.addClass(tile, '--selected');
				}
				else
				{
					BX.removeClass(tile, '--selected');
				}
			});
		},

		refreshSberB2bProfileAction()
		{
			BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'refreshSberB2bProfile',
				{
					mode: 'ajax',
				},
			).then(
				(response) => {
					this.auth.HAS_AUTH = Boolean(response.data.hasAuth);
					this.auth.PROFILE = response.data.profile || false;
					this.auth.REAUTH_REQUIRED = Boolean(response.data.reauthRequired);
					this.auth.ERROR = false;
					this.showSberB2bBlocks();
				},
				() => {
					this.showSberB2bConnectionError(this.refreshSberB2bProfileAction.bind(this));
				},
			);
		},

		openSlider: function()
		{
			var firstLoad = true;
			var sliderOptions = {
				allowChangeHistory: false,
				events: {
					onLoad: function (e)
					{
						if (firstLoad)
						{
							var slider = e.getSlider();
							this.updatePaySystemForm(slider);
							firstLoad = false;
						}
					}.bind(this),
					onClose: function (e)
					{
						var slider = e.getSlider(), paySystemFormData;
						paySystemFormData = this.getPaySystemFormData(slider);

						if (paySystemFormData.hasOwnProperty('ID') && paySystemFormData.ID > 0)
						{
							this.paySystemId = paySystemFormData.ID;

							this.updateCommonSettingsForm(paySystemFormData);

							this.savePaySystem().then(function(response) {
								slider.destroy();

								this.slider.url = BX.util.add_url_param(this.slider.url, { ID: this.paySystemId });
								this.slider.setFrameSrc();

								this.slider.reload();
							}.bind(this));
						}
						else
						{
							this.updateCommonSettingsForm(paySystemFormData);
						}
					}.bind(this),
				}
			};

			BX.SidePanel.Instance.open(this.getConnectPath(), sliderOptions);
		},

		onMessageSlider: function (e)
		{
			if (e.getEventId() === 'save')
			{
				if (this.paySystemId > 0)
				{
					this.slider.reload();
				}
				else
				{
					this.closeSlider();
				}
			}
		},

		closeSlider: function()
		{
			var savedInput = BX('salescenter-form-is-saved');
			if (savedInput)
			{
				savedInput.value = 'y';
			}
			if (this.slider)
			{
				this.slider.close();
			}
		},

		getConnectPath: function()
		{
			var connectPath = '/shop/settings/sale_pay_system_edit/?publicSidePanel=Y';
			if (this.paySystemId > 0)
			{
				connectPath += ('&ID=' + this.paySystemId);
			}
			else if (this.paySystemHandler)
			{
				connectPath += ('&ACTION_FILE=' + this.paySystemHandler);
				if (this.paySystemMode)
				{
					connectPath += ('&PS_MODE=' + this.paySystemMode);
				}
			}

			return connectPath;
		},

		savePaySystemAction: function(e)
		{
			e.preventDefault();

			this.savePaySystem().then(
				function(response) {
					BX.removeClass(this.buttonSaveNode, 'ui-btn-wait');
					this.hideError();
					this.closeSlider();
				}.bind(this),
				function (response) {
					BX.removeClass(this.buttonSaveNode, 'ui-btn-wait');

					const errors = response.errors || [];
					if (this.isSberB2b() && this.isSberB2bValidationError(errors))
					{
						this.showSberB2bAccountError(errors.map((error) => error.message).join(' '));
						this.sberB2bNodes.accountError.scrollIntoView({ block: 'center' });

						return;
					}

					this.showError(errors);

					if (response.data.hasOwnProperty('ID'))
					{
						this.paySystemId = response.data.ID;
						BX('ID').value = this.paySystemId;
					}

					window.scrollTo(0, 0);
				}.bind(this)
			);
		},

		savePaySystem: function()
		{
			var analyticsLabel, type;

			if (this.paySystemId > 0)
			{
				analyticsLabel = 'salescenterUpdatePaymentSystem';
			}
			else
			{
				analyticsLabel = 'salescenterAddPaymentSystem';
			}

			type = this.paySystemHandler;
			if (this.paySystemMode)
			{
				type = type + ':' + this.paySystemMode;
			}

			return BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'savePaySystem',
				{
					mode: 'ajax',
					data: this.getSaveData(),
					analyticsLabel: {
						analyticsLabel: analyticsLabel,
						type: type,
					},
				}
			);
		},

		getSaveData: function()
		{
			var saveData = this.getAllFormData(document);

			for (var name in this.paySystemFormData)
			{
				if (this.paySystemFormData.hasOwnProperty(name))
				{
					if (this.isObject(this.paySystemFormData[name]))
					{
						saveData.append(name, JSON.stringify(this.paySystemFormData[name]));
					}
					else
					{
						saveData.append(name, this.paySystemFormData[name]);
					}
				}
			}

			if (this.paySystemFormData.hasOwnProperty('NAME'))
			{
				saveData.append('ACTIVE', saveData.get('ACTIVE'));
				saveData.append('NAME', saveData.get('NAME'));
				saveData.append('DESCRIPTION', saveData.get('DESCRIPTION'));
				saveData.append('IS_CASH', saveData.get('IS_CASH'));
				saveData.append('CAN_PRINT_CHECK', saveData.get('CAN_PRINT_CHECK'));
			}

			return saveData;
		},

		updatePaySystemForm: function(slider)
		{
			var innerDoc,
				eventChange,
				target,
				observer,
				commonSettingsFormData;

			innerDoc = this.getSliderDocument(slider);
			commonSettingsFormData = this.getCommonSettingsFormData();

			if (this.paySystemId > 0)
			{
				this.setPaySystemFormFields(innerDoc, commonSettingsFormData);
			}
			else
			{
				target = innerDoc.getElementById('LOGOTIP').closest('span').firstChild;
				observer = this.elementObserver(target, function(mutation) {
					this.setPaySystemFormFields(innerDoc, commonSettingsFormData);
					observer.disconnect();
				}.bind(this));

				var psAction = innerDoc.getElementById('ACTION_FILE');
				if (psAction)
				{
					eventChange = new Event('change');
					psAction.dispatchEvent(eventChange);
				}
			}
		},

		setPaySystemFormFields: function(innerDoc, commonSettingsFormData)
		{
			var psAction,
				psMode,
				psaName,
				name,
				isCash,
				canPrintCheck,
				fiscalizationTab;

			psaName = innerDoc.getElementById('PSA_NAME');
			if (psaName && commonSettingsFormData.NAME)
			{
				psaName.value = commonSettingsFormData.NAME;
			}

			name = innerDoc.getElementById('NAME');
			if (name && commonSettingsFormData.NAME)
			{
				name.value = commonSettingsFormData.NAME;
			}

			isCash = innerDoc.getElementsByName('IS_CASH');
			if (isCash && commonSettingsFormData.IS_CASH)
			{
				isCash[0].value = commonSettingsFormData.IS_CASH;
			}

			psAction = innerDoc.getElementById('ACTION_FILE');
			if (psAction)
			{
				psAction.closest('tr').style.display = 'none';
			}

			psMode = innerDoc.getElementById('PS_MODE');
			// for the order document handler the mode is a document template chosen in this form,
			// so its selector and the "add template" button stay visible
			if (psMode && !psMode.closest('tr').querySelector('.bx-button-add-template'))
			{
				psMode.closest('tr').style.display = 'none';
			}

			if (commonSettingsFormData.CAN_PRINT_CHECK_SELF && commonSettingsFormData.CAN_PRINT_CHECK_SELF === 'Y')
			{
				canPrintCheck = innerDoc.getElementById('CAN_PRINT_CHECK');
				if (canPrintCheck)
				{
					canPrintCheck.closest('tr').style.display = 'none';
				}
			}
			else
			{
				canPrintCheck = innerDoc.getElementById('CAN_PRINT_CHECK');
				if (canPrintCheck && commonSettingsFormData.CAN_PRINT_CHECK)
				{
					canPrintCheck.checked = (commonSettingsFormData.CAN_PRINT_CHECK === 'Y');
				}
			}

			fiscalizationTab = innerDoc.getElementById('tab_cont_cashbox_edit');
			if (fiscalizationTab)
			{
				fiscalizationTab.style.display = 'none';
				innerDoc.getElementById('cashbox_edit').style.display = 'none';
			}

			try
			{
				var descriptionEditor = this.lookupDescriptionEditor(innerDoc);
				if (descriptionEditor)
				{
					descriptionEditor.SetEditorContent(BX.util.htmlspecialchars(commonSettingsFormData.DESCRIPTION));
					descriptionEditor.SaveContent();
					if (descriptionEditor.pEditorDocument)
					{
						BX.bind(descriptionEditor.pEditorDocument, 'click', BX.proxy(descriptionEditor.OnClick, descriptionEditor));
						BX.bind(descriptionEditor.pEditorDocument, 'mousedown', BX.proxy(descriptionEditor.OnMousedown, descriptionEditor));
					}
				}
			}
			catch (err)
			{
				//
			}
		},

		getPaySystemFormData: function(slider)
		{
			var innerDoc, paySystemFormData;
			innerDoc = this.getSliderDocument(slider);
			paySystemFormData = this.getAllFormDataList(innerDoc);

			try
			{
				var descriptionEditor = this.lookupDescriptionEditor(innerDoc);
				if (descriptionEditor)
				{
					descriptionEditor.SaveContent();
					paySystemFormData.DESCRIPTION = BX.util.htmlspecialcharsback(descriptionEditor.GetContent());
				}
			}
			catch (err)
			{
				//
			}

			return paySystemFormData;
		},

		updateCommonSettingsForm: function(paySystemFormData)
		{
			var id, name, description, isCash, canPrintCheck;
			var sliderData = this.getCommonSettingsFormData();

			id = BX('ID');
			name = BX('NAME');
			description = BX('DESCRIPTION');
			isCash = BX('IS_CASH');
			canPrintCheck = BX('CAN_PRINT_CHECK');

			if (id && paySystemFormData.ID)
			{
				id.value = paySystemFormData.ID;
			}

			if (name && paySystemFormData.NAME)
			{
				name.value = paySystemFormData.NAME;
			}

			if (description && paySystemFormData.DESCRIPTION)
			{
				description.value = paySystemFormData.DESCRIPTION;
			}

			if (isCash && paySystemFormData.IS_CASH)
			{
				isCash.value = paySystemFormData.IS_CASH;
			}

			if (canPrintCheck)
			{
				if (sliderData.CAN_PRINT_CHECK_SELF && sliderData.CAN_PRINT_CHECK_SELF === 'Y')
				{
					canPrintCheck.checked = true;
				}
				else
				{
					canPrintCheck.checked = !!(paySystemFormData.CAN_PRINT_CHECK && paySystemFormData.CAN_PRINT_CHECK === 'Y');
				}
			}

			this.paySystemFormData = paySystemFormData;
		},

		getCommonSettingsFormData: function()
		{
			var commonSettingsFormData;
			commonSettingsFormData = this.getAllFormDataList(document);
			return commonSettingsFormData;
		},

		onSendAdminSidePanelRequest: function(slider, url)
		{
			if (url.indexOf("action=delete") !== -1)
			{
				slider.close();
			}
		},

		elementObserver: function(target, callback)
		{
			if (!window.MutationObserver)
			{
				return;
			}

			var config = {
				attributes: true,
				childList: true,
				characterData: true
			};
			var observer = new MutationObserver(function(mutations) {
				mutations.forEach(function(mutation) {
					callback(mutation);
				});
			});
			observer.observe(target, config);

			return observer;
		},

		getAllFormDataJson: function(parentNode)
		{
			var fromDataList = this.getAllFormDataList(parentNode);
			return fromDataList ? JSON.stringify(fromDataList) : '';
		},

		getAllFormData: function(parentNode)
		{
			var allFormData = new FormData(),
				fromDataList = this.getAllFormDataList(parentNode);

			for (var i in fromDataList)
			{
				if (fromDataList.hasOwnProperty(i))
				{
					if (this.isObject(fromDataList[i]))
					{
						allFormData.append(i, JSON.stringify(fromDataList[i]))
					}
					else
					{
						allFormData.append(i, fromDataList[i])
					}
				}
			}

			return allFormData;
		},

		getAllFormDataList: function(parentNode)
		{
			var allFormData = {}, i, j, forms;

			if (!parentNode)
			{
				return allFormData;
			}

			forms = parentNode.getElementsByTagName('form');
			for(i = 0; i < forms.length; i++)
			{
				var formData = this.getFormData(forms[i]);
				for (j in formData)
				{
					if (formData.hasOwnProperty(j))
					{
						allFormData[j] = formData[j];
					}
				}
			}

			return allFormData;
		},

		getFormData: function(formNode)
		{
			var prepared = BX.ajax.prepareForm(formNode),
				i;

			for (i in prepared.data)
			{
				if (prepared.data.hasOwnProperty(i) && i === '')
				{
					delete prepared.data[i];
				}
			}

			return !!prepared && prepared.data ? prepared.data : {};
		},

		showErrorPopup: function(errors)
		{
			var contentNode, errorNode = [];
			errors.forEach(function (error) {
				errorNode.push(
					BX.create('p', {
							text: error.message
						}
					)
				);
			});

			if (!errorNode.length)
			{
				return;
			}

			contentNode = BX.create('div', {
					children: errorNode
				}
			);

			BX.UI.Dialogs.MessageBox.alert(
				contentNode,
				(messageBox) => messageBox.close(),
				BX.Loc.getMessage('SALESCENTER_SP_BUTTON_CLOSE'),
			);
		},

		showError: function(errors)
		{
			var text = '';

			errors.forEach(function (error) {
				text += error.message + '<br>';
			});

			if (this.errorMessageNode && text)
			{
				this.errorMessageNode.parentNode.style.display = 'block';
				this.errorMessageNode.innerHTML = text;
			}
		},

		hideError: function()
		{
			if (this.errorMessageNode)
			{
				this.errorMessageNode.innerHTML = '';
				this.errorMessageNode.parentNode.style.display = 'none';
			}
		},

		getSliderDocument: function(slider)
		{
			var sliderIframe, innerDoc;
			sliderIframe = slider.iframe;
			innerDoc = sliderIframe.contentDocument || sliderIframe.contentWindow.document;

			return innerDoc;
		},

		lookupDescriptionEditor: function(documentObject)
		{
			try
			{
				var windowObject = documentObject.defaultView || documentObject.parentWindow;
				var descriptionFrameObject = 'LightHTMLEditorhndl_dscr_0';
				if (this.paySystemId && this.paySystemId > 0)
				{
					descriptionFrameObject = 'LightHTMLEditorhndl_dscr_' + this.paySystemId;
				}
				return windowObject[descriptionFrameObject];
			}
			catch (err)
			{
				// assume no editor found
			}
		},

		showLogotip: function(input) {
			if (input.currentTarget.files && input.currentTarget.files[0]) {
				var reader = new FileReader();
				reader.onload = function(e) {
					BX('salescenter-img-preload').src = e.target.result;
				};

				reader.readAsDataURL(input.currentTarget.files[0]);
			}
		},

		onCloseSliderPopup: function(event)
		{
			var sliderDocument = this.getSliderDocument(event.slider);
			var savedInput = sliderDocument.getElementById('salescenter-form-is-saved');
			if(savedInput && savedInput.value === 'y')
			{
				return true;
			}
			var formData = this.getAllFormDataJson(sliderDocument);
			if (this.formData === formData || this.isClose === true)
			{
				this.isClose = false;
				return false;
			}

			event.action = false;

			if (this.isPopupShown)
			{
				return false;
			}

			BX.UI.Dialogs.MessageBox.confirm(
				BX.Loc.getMessage('SALESCENTER_SP_POPUP_CONTENT_MSGVER_1'),
				(messageBox) => {
					this.isPopupShown = false;
					this.isClose = true;

					messageBox.close();

					BX.SidePanel.Instance.getTopSlider().close();
				},
				BX.Loc.getMessage('SALESCENTER_SP_POPUP_BUTTON_CLOSE_MSGVER_1'),
				(messageBox) => {
					this.isPopupShown = false;

					messageBox.close();

					BX.SidePanel.Instance.getTopSlider().focus();
				},
				BX.Loc.getMessage('SALESCENTER_SP_POPUP_BUTTON_STAY'),
			);
			this.isPopupShown = true;

			return false;
		},

		isObject: function(value)
		{
			return value && typeof value === 'object' && value.constructor === Object;
		},

		remove: function(event)
		{
			var buttonRemoveNode = event.target;
			event.preventDefault();
			if(this.paySystemId > 0 && confirm(BX.message('SALESCENTER_SP_PAYSYSTEM_DELETE_CONFIRM')))
			{
				var type = this.paySystemHandler;
				if (this.paySystemMode)
				{
					type = type + ':' + this.paySystemMode;
				}

				BX.ajax.runComponentAction(
					'bitrix:salescenter.paysystem',
					'deletePaySystem',
					{
						mode: 'ajax',
						data: {paySystemId: this.paySystemId},
						analyticsLabel: {
							analyticsLabel: 'salescenterDeletePaymentSystem',
							type: type,
						},
					}
				).then(
					function() {
						BX.removeClass(buttonRemoveNode, 'ui-btn-wait');
						this.closeSlider();
					}.bind(this),
					function (response) {
						BX.removeClass(buttonRemoveNode, 'ui-btn-wait');
						this.showError(response.errors);
					}.bind(this)
				);
			}
			else
			{
				setTimeout(function()
				{
					BX.removeClass(buttonRemoveNode, 'ui-btn-wait');
				}, 100);
			}
		},

		change: function()
		{
			if (this.paySystemId <= 0)
			{
				return;
			}

			var sliderDocument = this.getSliderDocument(this.slider);
			var formData = this.getAllFormDataJson(sliderDocument);
			if (this.formData === formData)
			{
				BX.addClass(BX(this.buttonPanelId), 'ui-button-panel-wrapper-hide');

				return;
			}

			BX.removeClass(BX(this.buttonPanelId), 'ui-button-panel-wrapper-hide');
		},

		openSettingsForm(url)
		{
			BX.SidePanel.Instance.open(url, {
				cacheable: false,
				allowChangeHistory: false,
				width: 500
			});
		},

		onAddSettings(event)
		{
			var data = event.getData();
			if (data && data.handlerClassName)
			{
				this.getPaySystemSettingsData(data.handlerClassName).then(
					function (response)
					{
						var responseData = response.data;

						this.reloadSettingsBlockOnAdd(data.handlerClassName, responseData);

						if (responseData.IS_SETTINGS_EXISTS)
						{
							this.showNotificationOnAddSetting();
						}
					}.bind(this)
				);
			}
		},

		getPaySystemSettingsData(handlerClassName)
		{
			return BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'getPaySystemSettingsData',
				{
					mode: 'class',
					data: {
						'handlerClassName': handlerClassName,
					}
				}
			);
		},

		reloadSettingsBlockOnAdd(handlerClassName, responseData)
		{
			var paySystemSettings = responseData.PAY_SYSTEM_ROBOKASSA_SETTINGS;

			if (paySystemSettings && paySystemSettings.IS_SUPPORT_SETTINGS)
			{
				if (paySystemSettings.IS_ONLY_COMMON_SETTINGS_EXISTS)
				{
					this.addLogoutMenuItem();

					var paySystemFormLinkText = this.settingsFormLinkNameCodeMap['DEFAULT'];

					handlerClassName = this.handlerClassName.replace(/\/\//g, "/");
					if (this.settingsFormLinkNameCodeMap.hasOwnProperty(handlerClassName))
					{
						paySystemFormLinkText = this.settingsFormLinkNameCodeMap[handlerClassName]['EXIST'];
					}

					BX('salescenter-settings-paysystem-form-link').textContent = paySystemFormLinkText;
				}

				if (
					paySystemSettings.IS_SETTINGS_EXISTS
					&& BX('salescenter-settings-paysystem-register-component')
				)
				{
					BX.remove(BX('salescenter-settings-paysystem-register-component'));
				}
			}
		},

		showNotificationOnAddSetting()
		{
			window.top.BX.UI.Notification.Center.notify({
				content: BX.message('SALESCENTER_SP_PAYSYSTEM_SETTINGS_ADD_NOTIFICATION'),
			});
		},

		logoutFromSettings()
		{
			this.deletePaySystemSettings().then(
				function ()
				{
					this.getPaySystemSettingsData(this.handlerClassName).then(
						function (response)
						{
							var responseData = response.data;
							if (!responseData.IS_SETTINGS_EXISTS)
							{
								this.removeLogoutMenuItem();
								this.getRegisterPaySystemComponentAction().then(
									function (response)
									{
										this.reloadSettingsBlockOnLogout(response.data);
									}.bind(this)
								);
							}
						}.bind(this)
					);
			}.bind(this));
		},

		deletePaySystemSettings()
		{
			return BX.ajax.runAction("sale.paysystem.settings.robokassa.delete", {});
		},

		getRegisterPaySystemComponentAction()
		{
			return BX.ajax.runAction("sale.paysystem.settings.robokassa.getRegisterComponent", {});
		},

		reloadSettingsBlockOnLogout(componentData)
		{
			if (BX('salescenter-settings-paysystem-register-component'))
			{
				BX.remove(BX('salescenter-settings-paysystem-register-component'));
			}

			var buttonContainerTop = BX('salescenter-settings-block');
			if (buttonContainerTop)
			{
				var paysystemRegisterComponent = BX.create(
					'span',
					{
						props: {
							id: 'salescenter-settings-paysystem-register-component'
						},
					}
				);

				BX.html(paysystemRegisterComponent, componentData.html);
				buttonContainerTop.prepend(paysystemRegisterComponent);

				var paySystemFormLinkText = this.settingsFormLinkNameCodeMap['DEFAULT'];

				var handlerClassName = this.handlerClassName.replace(/\/\//g, "/");
				if (this.settingsFormLinkNameCodeMap.hasOwnProperty(handlerClassName))
				{
					paySystemFormLinkText = this.settingsFormLinkNameCodeMap[handlerClassName]['NEW'];
				}

				BX('salescenter-settings-paysystem-form-link').textContent = paySystemFormLinkText;
			}
		}
	};

	if (BX.SalecenterPaySystemCashbox)
		return;

	BX.SalecenterPaySystemCashbox = {
		init: function (parameters) {
			this.paySystemId = parameters.paySystemId;
			this.formNode = BX(parameters.formId);
			this.cashboxContainerInfoNode = BX(parameters.cashboxContainerInfoId);
			this.cashboxContainerNode = BX(parameters.cashboxContainerId);
			this.cashboxWarningContainerNode = BX(parameters.cashboxWarningContainerId);
			this.canPrintCheckNode = BX(parameters.canPrintCheckId);

			this.cashboxSwitchet = null;

			this.containerNodeList = {
				'settings': BX(parameters.containerList.settings),
				'cashboxSettings': BX(parameters.containerList.cashboxSettings),
			};

			this.section = parameters.section;
			this.fields = parameters.fields;

			this.initSwitcher();

			this.renderSettings(this.cashboxContainerNode);
		},

		renderSettings: function (cashboxContainerNode)
		{
			Object.keys(this.section).forEach(function (name) {
				if (this.fields[name])
				{
					var section = this.section[name];
					var sectionType = section.type;

					if (this.containerNodeList[sectionType])
					{
						this.containerNodeList[sectionType].appendChild(this.renderSection(section, this.fields[name]));
					}
					else
					{
						cashboxContainerNode.appendChild(this.renderSection(section, this.fields[name]));
					}
				}
			}.bind(this));
		},

		renderSection: function (section, fields)
		{
			var sectionNode = BX.create('div', {
				props: {
					className: 'salescenter-editor-section-content'
				}
			});

			var title = BX.create('div', {
				props: {
					className: 'salescenter-paysystem-section-title salescenter-paysystem-angle-icon-after'
				},
				children: [
					BX.create('div', {
						props: {
							className: 'salescenter-paysystem-section-title-block',
						},
						children: [
							BX.create('div', {
								props: {
									className: 'ui-title-6',
								},
								text: section.title,
							}),
							section.hint && BX.UI.Hint.createNode(section.hint),
						],
					}),
					BX.create('div', {
						props: {
							className: 'salescenter-paysystem-angle-icon'
						}
					})
				],
			});
			sectionNode.appendChild(title);

			sectionNode.appendChild(BX.create('div', {
				props: {
					className: 'ui-hr'
				}
			}));

			var innerContent = BX.create('div');
			if (section.collapsed === 'Y')
			{
				BX.hide(innerContent);
			}
			sectionNode.appendChild(innerContent);

			if (section.warning)
			{
				if (BX.Type.isArray(section.warning))
				{
					section.warning.forEach((warningElement) => {
						innerContent.appendChild(BX.create('div', {
							props: {
								className: 'ui-alert ui-alert-warning',
							},
							text: warningElement,
						}));
					});
				}
				else
				{
					innerContent.appendChild(BX.create('div', {
						props: {
							className: 'ui-alert ui-alert-warning',
						},
						text: section.warning,
					}));
				}
			}

			fields.forEach(function (field) {
				var blockNode = BX.create('div', {
					props: {
						className: 'salescenter-editor-content-block'
					}
				})

				this.renderField(field).forEach(function (itemNode) {
					blockNode.appendChild(itemNode);
				});

				innerContent.appendChild(blockNode);
			}.bind(this));

			title.addEventListener('click', function()
			{
				BX.toggle(innerContent);
			});

			return sectionNode;
		},

		renderField: function (field)
		{
			if (field.type === 'checkbox')
			{
				return this.renderCheckbox(field);
			}

			if (field.type === 'select')
			{
				return this.renderSelect(field);
			}

			return this.renderString(field);
		},

		renderString: function (field)
		{
			var result = [];

			result.push(BX.create('div', {
				props: {
					className: 'ui-ctl-label-text' + ((field.required) ? ' salescenter-paysystem-control-required' : '')
				},
				text: field.label
			}));

			result.push(BX.create('div', {
				props: {
					className: 'ui-ctl ui-ctl-textbox ui-ctl-w100'
				},
				html: field.input
			}));

			if (field.hint)
			{
				result.push(BX.create('div', {
					props: {
						className: 'ui-ctl-label-text'
					},
					style: {
						marginTop: '5px'
					},
					children: [
						BX.create('span', {
							props: {
								className: 'salescenter-editor-content-logo-hint'
							},
							text: field.hint
						})
					]
				}));
			}

			return result;
		},

		renderSelect: function (field)
		{
			var result = [];

			result.push(BX.create('div', {
				props: {
					className: 'ui-ctl-label-text' + ((field.required) ? ' salescenter-paysystem-control-required' : '')
				},
				text: field.label
			}));

			var dropdown = BX.create('div', {
				props: {
					className: 'ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100'
				},
				children: [
					BX.create('div', {
						props: {
							className: 'ui-ctl-after ui-ctl-icon-angle'
						}
					})
				],
			});

			dropdown.insertAdjacentHTML('beforeend', field.input);
			result.push(dropdown);

			return result;
		},

		renderCheckbox: function (field)
		{
			var result = [];

			var label = BX.create('label', {
				props: {
					className: 'ui-ctl ui-ctl-checkbox ui-ctl-w100'
				},
				html: field.input
			});
			label.querySelectorAll('input[type="checkbox"]').forEach(function (checkbox) {
				checkbox.classList.add('salescenter-a11y-focusable');
			});
			label.appendChild(BX.create('div', {
				props: {
					className: 'ui-ctl-label-text' + ((field.required) ? ' salescenter-paysystem-control-required' : '')
				},
				text: field.label
			}));

			result.push(label);

			return result;
		},

		initSwitcher: function()
		{
			var nodes = this.formNode.getElementsByClassName('js-cashbox-ui-switcher');
			nodes = BX.convert.nodeListToArray(nodes);
			nodes.forEach(function (node) {
				if (node.getAttribute('data-switcher-init'))
				{
					return;
				}

				var switcher = new BX.UI.Switcher({node: node});
				this.cashboxSwitchet = switcher;
				this.canPrintCheckNode.onchange = () => this.onToggleCanPrintCheckNode(this.canPrintCheckNode);

				BX.addCustomEvent(switcher, 'unchecked', BX.proxy(this.onToggleCashboxSwitcher.bind(this, switcher)));
				BX.addCustomEvent(switcher, 'checked', BX.proxy(this.onToggleCashboxSwitcher.bind(this, switcher)));
			}.bind(this));
		},

		onToggleCashboxSwitcher: function (switcher)
		{
			BX.SalecenterPaySystem.change();
			if (switcher.isChecked())
			{
				this.canPrintCheckNode.checked = true;
				this.cashboxContainerInfoNode.classList.remove("salescenter-paysystem-cashbox-block--disabled");
				if (this.cashboxWarningContainerNode)
				{
					BX.hide(this.cashboxWarningContainerNode);
				}

				this.showCashboxSettings();
			}
			else
			{
				this.cashboxContainerInfoNode.classList.add("salescenter-paysystem-cashbox-block--disabled");
				if (this.cashboxWarningContainerNode)
				{
					BX.show(this.cashboxWarningContainerNode);
				}

				this.hideCashboxSettings();
			}
		},

		onToggleCanPrintCheckNode: function (switcherNode)
		{
			// this switcher is just a HTML node, not UI switcher. This node doesn't have an isChecked() method
			if (switcherNode.checked === false)
			{
				this.cashboxSwitchet.check(false);
			}
		},

		showCashboxSettings: function ()
		{
			BX('salescenter-paysystem-cashbox').style.display = 'block';
		},

		hideCashboxSettings: function ()
		{
			BX('salescenter-paysystem-cashbox').style.display = 'none';
		},

		reloadCashboxSettings: function (kkmId)
		{
			var self = this;

			BX.ajax.runComponentAction(
				'bitrix:salescenter.paysystem',
				'reloadCashboxSettings',
				{
					mode: 'class',
					data: {
						'paySystemId': this.paySystemId,
						'kkmId': kkmId.value
					}
				}
			).then(
				function (response)
				{
					if (response.data.hasOwnProperty('IS_FISCALIZATION_ENABLE'))
					{
						var isFiscalizationEnable = response.data.IS_FISCALIZATION_ENABLE;
						self.cashboxSwitchet.check(isFiscalizationEnable);
					}

					self.section = response.data.CASHBOX.section;
					self.fields = response.data.CASHBOX.fields;

					self.resetAllSection();

					if (self.section)
					{
						self.renderSettings(self.cashboxContainerNode);
					}
				}
			);
		},

		resetSection: function(section)
		{
			section.forEach(function (name) {
				var sectionType = this.section[name].type;
				if (this.containerNodeList[sectionType])
				{
					this.containerNodeList[sectionType].innerHTML = '';
				}
			}.bind(this));
		},

		resetAllSection: function ()
		{
			Object.keys(this.containerNodeList).forEach(function (name) {
				this.containerNodeList[name].innerHTML = '';
			}.bind(this));
		}
	};
})(window);
