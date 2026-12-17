;(function ()
{
	BX.namespace('BX.Mail.Client.Message.List.UserInterfaceManager');
	BX.Mail.Client.Message.List.UserInterfaceManager = function (options)
	{
		this.gridId = options.gridId;
		this.isDraftMode = options.isDraftMode === true || options.isScheduledMode === true;
		this.filterId = options.filterId || options.gridId;
		this.spamDir = options.spamDir;
		this.outcomeDir = options.outcomeDir;
		this.inboxDir = options.inboxDir;
		this.trashDir = options.trashDir;
		this.MESSAGE_MAIL_HREF_LIST = options.MESSAGE_MAIL_HREF_LIST || [];
		this.enableNextPage = options.enableNextPage || false;
		this.settingsMenu = options.settingsMenu;
		this.crmActionBtnRole = 'crm-action';
		this.hideClassName = 'main-ui-hide';
		this.settingsToggle = document.getElementsByClassName('mail-list-settings-menu-popup-toggle')[0];
		this.isCurrentFolderSpam = false;
		this.isCurrentFolderTrash = false;
		this.isCurrentFolderOutcome = false;
		this.favoritesSectionActive = options.favoritesSectionActive === true;
		if (!this.isDraftMode)
		{
			this.setLastDir();
			this.setCurrentFolderFlags(this.getFilterInstance());
		}
		this.addEventHandlers();
		if (!this.isDraftMode && this.usesLegacyGrid())
		{
			this.setDefaultBtnTitles();
		}
	};

	BX.Mail.Client.Message.List.UserInterfaceManager.prototype = {
		/**
		 * Under the option the list is drawn by `mail.client.message-grid`, and that grid owns the panel of
		 * mass actions: leading the panel from here as well would give one rule two owners.
		 */
		usesLegacyGrid: function ()
		{
			return BX.message('MAIL_MESSAGE_GRID_VUE_ENABLED') !== 'Y';
		},
		addEventHandlers: function ()
		{
			if (this.settingsToggle)
			{
				BX.bind(this.settingsToggle, 'click', BX.delegate(this.onSettingsToggleClick, this));
			}

			if (this.isDraftMode)
			{
				return;
			}

			BX.addCustomEvent('BX.Main.Filter:apply', this.onApplyFilter.bind(this));
			BX.addCustomEvent('BX.UI.ActionPanel:showPanel', this.setDefaultBtnOnShow.bind(this));
			BX.addCustomEvent('Grid::updated', function(){
				if(this.getGridInstance().getRows().getSelectedIds().length > 0)
				{
					BX.onCustomEvent(window,'Grid::thereSelectedRows');
				}
			}.bind(this));

			// the new grid writes the pairs of buttons of the panel itself
			if (this.usesLegacyGrid())
			{
				BX.addCustomEvent('BX.UI.ActionPanel:hidePanel', this.setDefaultBtnTitles.bind(this));
				BX.addCustomEvent('Grid::thereSelectedRows', this.handleGridSelectItem.bind(this));
				BX.addCustomEvent('Grid::allRowsSelected', this.handleGridSelectItem.bind(this));
			}

			BX.addCustomEvent('mail:openMessageForView',
				function(event)
				{
					var messageId = event['id'];
					var row = BX.findParent(document.querySelector('.mail-msg-list-cell-' + messageId), {tagName: 'tr'});
					if (row && BX.Mail.Home.MessageList?.shouldRefuseMigrationActionForMessageIds?.([row.dataset.id]) === true)
					{
						return;
					}
					if (row && row.dataset.id
						&& row.getElementsByClassName('mail-msg-list-cell-unseen').length !== 0)
					{
						if(this.getActionFolder() !== '')
						{
							BX.Mail.Home.Counters.updateCounters([
								{
									name: this.getActionFolder(),
									lower: true,
									count: 1,
								},
							]);
						}

						this.onMessagesRead([row.dataset.id], {action: 'markAsSeen'});
					}

				}.bind(this)
			)

			BX.addCustomEvent(
				'SidePanel.Slider:onMessage',
				function (event)
				{
					if (event.getEventId() === 'Mail.Client.MessageCreatedSuccess')
					{
						var data = event.getData();
						if (data && data.undoSendProjection)
						{
							return;
						}

						if (this.isCurrentFolderOutcome)
						{
							BX.Mail.Home.Grid.reloadTable();
						}
					}
				}.bind(this)
			);

			this.trackActionPanelStyleChange();
			BX.addCustomEvent(window, 'onPopupShow', function (popupWindow)
			{
				if (!(popupWindow.uniquePopupId.indexOf('menu-popup-main-grid-actions-menu-') == 0
					&& popupWindow.getPopupContainer()
					&& popupWindow.bindElement && popupWindow.bindElement.parentElement))
				{
					return;
				}
				var tableRow = BX.findParent(
					popupWindow.bindElement.parentElement,
					{className: 'main-grid-row'}
				);
				if (!tableRow || !this.getGridInstance().getRows().getById(tableRow.dataset.id))
				{
					return;
				}
				this.updateRowMenuSeenBtn(popupWindow);
				this.updateRowMenuSpamBtn(popupWindow);
				this.updateRowMenuCrmBtn(popupWindow);
			}.bind(this));
		},
		onCrmBindingDeleted: function (messageId)
		{
			var bindingWrapper = document.querySelector('.js-bind-' + messageId+'.mail-binding-crm.mail-ui-active');
			if (!bindingWrapper)
			{
				return;
			}
			bindingWrapper.deactivation();
			this.updateGridByUnbindFilter();
		},
		trackActionPanelStyleChange: function ()
		{
			var actionPanel = BX.Mail.Home.GridActionPanels && BX.Mail.Home.GridActionPanels[this.gridId];
			if (!actionPanel)
			{
				return;
			}

			var gridInstance = BX.Main.gridManager.getById(this.gridId).instance;
			var checkbox = this.addCheckAllCheckbox(actionPanel, gridInstance);
			BX.Mail.Home.Grid.setCheckboxNodeForCheckAll(checkbox);
		},
		addCheckAllCheckbox: function (actionPanel, gridInstance)
		{
			var targetNode = actionPanel.getPanelContainer();
			var checkbox = targetNode.querySelector(
				'[data-mail-grid-check-all="' + gridInstance.getId() + '"]'
			);
			if (checkbox)
			{
				return checkbox;
			}

			checkbox = BX.create(
				'input',
				{
					'props': {
						'type': 'checkbox',
						'disabled': gridInstance.getRows().getCountDisplayed() == 0,
						title: BX.message('INTERFACE_MAIL_CHECK_ALL'),
					},
					'attrs': {
						'data-mail-grid-check-all': gridInstance.getId(),
					},
					'style': {
						'verticalAlign': 'middle'
					}
				}
			);

			var container = BX.create(
				'span',
				{
					'style': {
						'display': 'inline-block',
						'height': '100%',
						'paddingLeft': '10px'
					},
					'children': [
						checkbox,
						BX.create(
							'span',
							{
								'style': {
									'display': 'inline-block',
									'height': '100%',
									'verticalAlign': 'middle'
								}
							}
						)
					]
				}
			);

			var getCheckAllCheckboxes = gridInstance.getCheckAllCheckboxes.bind(gridInstance);
			gridInstance.getCheckAllCheckboxes = function ()
			{
				var list = getCheckAllCheckboxes();

				list.push(new BX.Grid.Element(checkbox));

				return list;
			};

			var enableCheckAllCheckboxes = gridInstance.enableCheckAllCheckboxes.bind(gridInstance);
			gridInstance.enableCheckAllCheckboxes = function ()
			{
				setTimeout(
					function ()
					{
						if (gridInstance.getRows().getCountDisplayed() > 0)
						{
							enableCheckAllCheckboxes();
						}
					},
					0
				);
			};

			gridInstance.bindOnCheckAll();

			targetNode.insertBefore(container, targetNode.firstChild);
			var resetNode = targetNode.querySelector('[data-role="action-panel-total"]');
			resetNode.onclick = function()
			{
				gridInstance.getRows().unselectAll();
				gridInstance.adjustCheckAllCheckboxes();
				actionPanel.setTotalSelectedItems(0);
				actionPanel.hidePanel(gridInstance);
			};

			return checkbox;
		},
		showElement: function (element, force)
		{
			if (element && force)
			{
				element.style.display = 'block';
			}
			else if (element)
			{
				element.classList.remove(this.hideClassName);
			}
		},
		hideElement: function (element, force)
		{
			if (element && force)
			{
				element.style.display = 'none';
			}
			else if (element)
			{
				element.classList.add(this.hideClassName);
			}
		},
		updateRowMenuSpamBtn: function (popupWindow)
		{
			var notSpamBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="not-spam"]'), {className: 'menu-popup-item'});
			var spamBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="spam"]'), {className: 'menu-popup-item'});
			if (this.isCurrentFolderSpam)
			{
				this.showElement(notSpamBtn, true);
				this.hideElement(spamBtn, true);
			}
			else
			{
				this.showElement(spamBtn, true);
				this.hideElement(notSpamBtn, true);
			}
		},
		updateRowMenuCrmBtn: function (popupWindow)
		{
			var tableRow = BX.findParent(popupWindow.bindElement.parentElement, {className: 'main-grid-row'});
			if (tableRow && tableRow.dataset && tableRow.dataset.id)
			{
				var gridRow = this.getGridInstance().getRows().getById(tableRow.dataset.id);
				if (gridRow)
				{
					gridRow.getActionsMenu();
				}
				var addCrmBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="crm"]'), {className: 'menu-popup-item'});
				var excludeCrmBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="not-crm"]'), {className: 'menu-popup-item'});

				var showAddCrmBtn = this.isAddToCrmActionAvailable(gridRow.node);
				if (showAddCrmBtn)
				{
					this.showElement(addCrmBtn, true);
					this.hideElement(excludeCrmBtn, true);
				}
				else
				{
					this.showElement(excludeCrmBtn, true);
					this.hideElement(addCrmBtn, true);
				}
			}
		},
		isAddToCrmActionAvailable: function (container)
		{
			if (container)
			{
				var bindingWrapper = container.querySelector('.mail-binding-crm.mail-ui-active');

				if (bindingWrapper)
				{
					return false;
				}
			}
			return true;
		},
		updateRowMenuSeenBtn: function (popupWindow)
		{
			var tableRow = BX.findParent(popupWindow.bindElement.parentElement, {className: 'main-grid-row'});
			if (tableRow && tableRow.dataset && tableRow.dataset.id)
			{
				var gridRow = this.getGridInstance().getRows().getById(tableRow.dataset.id);
				if (gridRow)
				{
					gridRow.getActionsMenu();
				}

				var notReadBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="not-read"]'), {className: 'menu-popup-item'});
				var readBtn = BX.findParent(popupWindow.getPopupContainer().querySelector('[data-role^="read"]'), {className: 'menu-popup-item'});

				var actionName = this.isSelectedRowsHaveClass('mail-msg-list-cell-unseen', tableRow.dataset.id) ? 'markAsSeen' : 'markAsUnseen';
				if (actionName === 'markAsSeen')
				{
					this.showElement(readBtn, true);
					this.hideElement(notReadBtn, true);
				}
				else
				{
					this.showElement(notReadBtn, true);
					this.hideElement(readBtn, true);
				}
			}
		},
		onMessagesRead: function (selectedIds, params)
		{
			this.changeMessageRead(selectedIds, params);
			this.updateGridByUnseenFilter();
		},
		updateGridByUnseenFilter: function ()
		{
			var filter = this.getFilterInstance();
			if (filter.getFilterFieldsValues() && filter.getFilterFieldsValues()['IS_SEEN'] !== '')
			{
				BX.Mail.Home.Grid.reloadTable();
			}
		},
		updateGridByUnbindFilter: function ()
		{
			var filter = this.getFilterInstance();
			if (filter.getFilterFieldsValues() && filter.getFilterFieldsValues()['BIND'] !== '')
			{
				BX.Mail.Home.Grid.reloadTable();
			}
		},
		onPopupMenuFirstShow(popupWindow)
		{
			BX.bind(
				popupWindow.contentContainer,
				'click',
				() => {
					popupWindow.close();
				},
			);
		},
		onSettingsToggleClick: function ()
		{
			var popup = BX.PopupMenu.create(
				'mail-msg-list-settings-menu',
				this.settingsToggle,
				this.settingsMenu,
				{
					events: {
						onPopupFirstShow: this.onPopupMenuFirstShow
					}
				}
			);

			popup.popupWindow.isShown() ? popup.close() : popup.show();
		},
		changeMessageRead: function (selectedIds, params)
		{
			if (params.action === 'markAsSeen')
			{
				for (var i = 0; i < selectedIds.length; i++)
				{
					var row = this.getGridInstance().getRows().getById(selectedIds[i]);
					if (row && row.node)
					{
						var columns = row.node.getElementsByClassName('mail-msg-list-cell-unseen');
						for (var j = columns.length - 1; j >= 0; j--)
						{
							columns[j].classList.remove('mail-msg-list-cell-unseen');
							row.node.setAttribute("unseen", "false");
						}
					}
				}
			}
			else if (params.action === 'markAsUnseen')
			{
				for (var i = 0; i < selectedIds.length; i++)
				{
					var row = this.getGridInstance().getRows().getById(selectedIds[i]);

					if (row && row.node)
					{
						var oldMessage = row.node.getElementsByClassName('mail-msg-list-cell-old');

						if (!(oldMessage && oldMessage.length) )
						{
							row.node.setAttribute("unseen", "true");

							var unseenColumnIds = ['FROM', 'SUBJECT', 'DATE'];
							for (var j = 0; j < unseenColumnIds.length; j++)
							{
								var unseenCell = row.node.querySelector('[data-column-id="' + unseenColumnIds[j] + '"]');
								if (unseenCell)
								{
									unseenCell.classList.add('mail-msg-list-cell-unseen');
								}
							}
						}
					}
				}
			}
		},
		handleGridSelectItem: function ()
		{
			this.updateSeenBtn();
			this.updateCrmBtn();
			this.updateSpamBtn();

			var event = document.createEvent("Event");
			event.initEvent("resize", true, true);
			window.dispatchEvent(event);
		},
		activateBtn: function (activatingBtnRole, show)
		{
			show = show === undefined || show === true;

			this.toggleButton(activatingBtnRole, show);
			this.toggleButton('not-' + activatingBtnRole, !show);
		},
		toggleButton: function(role, show)
		{
			var buttons = document.querySelectorAll('[data-role^="' + role + '"]');

			Array.prototype.slice.call(buttons, 0).forEach(
				function (title)
				{
					var button = BX.findParent(title, {className: "ui-action-panel-item"});
					button = button ? button : BX.findParent(title, {className: 'main-grid-row'});
					show ? this.showElement(button) : this.hideElement(button);
				}.bind(this)
			);
		},
		updateCrmBtn: function ()
		{
			var selectedIds = this.getGridInstance().getRows().getSelectedIds();
			if (selectedIds.length !== 1)
			{
				this.activateBtn(this.crmActionBtnRole);
				return;
			}
			var row = this.getGridInstance().getRows().getById(selectedIds[0]);
			if (!(row && row.node))
			{
				return;
			}
			var showAddToCrm = this.isAddToCrmActionAvailable(row.node);

			var crmBtn = BX.Mail.Home.Grid.getPanel().getItemById('addToCrm');
			var notCrmBtn = BX.Mail.Home.Grid.getPanel().getItemById('excludeFromCrm');

			if (!crmBtn || !notCrmBtn)
			{
				return;
			}

			if (showAddToCrm)
			{
				notCrmBtn.hide();
				crmBtn.showAsInlineBlock();
			}
			else
			{
				notCrmBtn.showAsInlineBlock();
				crmBtn.hide();
			}
		},
		updateSpamBtn: function ()
		{
			var notSpamBtn = BX.Mail.Home.Grid.getPanel().getItemById('notSpam');
			var spamBtn = BX.Mail.Home.Grid.getPanel().getItemById('spam');

			if (this.isCurrentFolderSpam)
			{
				notSpamBtn.showAsInlineBlock();
				spamBtn.hide();
			}
			else
			{
				spamBtn.showAsInlineBlock();
				notSpamBtn.hide();
			}
		},
		updateSeenBtn: function ()
		{
			var actionName = this.isSelectedRowsHaveClass('mail-msg-list-cell-unseen') ? 'markAsSeen' : 'markAsUnseen';
			var selectedIds = this.getGridInstance().getRows().getSelectedIds();
			var oldMessagesNumber = this.isSelectedRowsHaveClass('mail-msg-list-cell-old');

			var notReadBtn = BX.Mail.Home.Grid.getPanel().getItemById('notRead');
			var readBtn = BX.Mail.Home.Grid.getPanel().getItemById('read');

			if (!notReadBtn || !readBtn)
			{
				return;
			}

			if(selectedIds.length === oldMessagesNumber)
			{
				readBtn.hide();
				notReadBtn.hide();
			}
			else
			{

				if (actionName === 'markAsSeen')
				{
					notReadBtn.hide();
					readBtn.showAsInlineBlock();
				}
				else
				{
					notReadBtn.showAsInlineBlock();
					readBtn.hide();
				}
			}

		},
		setDefaultBtnOnShow: function (panel)
		{
			panel.items.forEach(function(item) {

			if(item && item instanceof BX.UI.ActionPanel.Item)
			{
				if(this.getCurrentFolder() === '[Gmail]/All Mail' && item['id']==='deleteImmediately')
				{
					item.disable();
					item.layout.container.removeAttribute('onclick');
				}
			}}.bind(this));
		}
		,
		setDefaultBtnTitles: function (panel)
		{
			if(panel && Array.isArray(panel.items))
			{
				panel.items.forEach(function(item) {
					if(item && item instanceof BX.UI.ActionPanel.Item)
					{
						item.layout.container.removeAttribute('onclick');
					}
				});
			}

			var popup = BX.Main.MenuManager.getMenuById('ui-action-panel-item-popup-menu');
			popup && popup.close();

			var notReadBtn = BX.Mail.Home.Grid.getPanel().getItemById('notRead');
			var readBtn = BX.Mail.Home.Grid.getPanel().getItemById('read');
			var notSpamBtn = BX.Mail.Home.Grid.getPanel().getItemById('notSpam');
			var spamBtn = BX.Mail.Home.Grid.getPanel().getItemById('spam');
			var crmBtn = BX.Mail.Home.Grid.getPanel().getItemById('addToCrm');
			var notCrmBtn = BX.Mail.Home.Grid.getPanel().getItemById('excludeFromCrm');

			if (typeof notReadBtn !== 'undefined')
			{
				notReadBtn.hide();
			}
			if (typeof notSpamBtn !== 'undefined')
			{
				notSpamBtn.hide();
			}
			if (typeof readBtn !== 'undefined')
			{
				readBtn.showAsInlineBlock();
			}

			if (typeof spamBtn !== 'undefined')
			{
				spamBtn.showAsInlineBlock();
			}

			if (typeof crmBtn !== 'undefined')
			{
				crmBtn.showAsInlineBlock();
			}

			if (typeof notCrmBtn !== 'undefined')
			{
				notCrmBtn.hide();
			}

			BX.style(readBtn.layout.container,'display','inline-block');

			var event = document.createEvent("Event");
			event.initEvent("resize", true, true);
			window.dispatchEvent(event);
		},
		getFilterInstance: function ()
		{
			return BX.Main.filterManager.getById(this.filterId);
		},
		onApplyFilter: function (id, data, filterInstance, promise, params)
		{
			if (id !== this.filterId)
			{
				return;
			}
			this.setCurrentFolderFlags(filterInstance);
			if (this.usesLegacyGrid())
			{
				this.setDefaultBtnTitles();
			}
			this.announceDirectoryChange();
		},
		/**
		 * The word about the folder and the fetch used to come from the block the component returns with every
		 * ajax answer of its own (template.php:753). The new grid asks the component for nothing, so that block
		 * never runs again; the old path still says the word from there, and saying it here too would fetch twice.
		 */
		announceDirectoryChange: function ()
		{
			if (this.usesLegacyGrid())
			{
				return;
			}

			if (this.getLastDir() === this.getCurrentFolder())
			{
				return;
			}

			this.setLastDir();
			BXMailMailbox.sync(BX.Mail.Home.ProgressBar, this.filterId, true, true);
		},
		/**
		 * The favorites section spans the folders of the mailbox, and the server drops the folder of the filter
		 * there: neither a preset nor the folder field names the folder the actions of the list work in.
		 */
		setFavoritesSectionActive: function (active)
		{
			this.favoritesSectionActive = active === true;
			if (this.isDraftMode)
			{
				return;
			}

			this.setCurrentFolderFlags(this.getFilterInstance());
			if (this.usesLegacyGrid())
			{
				this.setDefaultBtnTitles();
			}
		},
		setCurrentFolderFlags: function (filterInstance)
		{
			if (this.favoritesSectionActive)
			{
				this.isCurrentFolderTrash = false;
				this.isCurrentFolderSpam = false;
				this.isCurrentFolderOutcome = false;

				return;
			}

			var presetName = filterInstance.getPreset().getCurrentPresetId();
			this.isCurrentFolderTrash = (this.trashDir !== '' && (
					presetName === 'trash' ||
					(filterInstance.getFilterFieldsValues() && filterInstance.getFilterFieldsValues()['DIR'] === this.trashDir)
				)
			);
			this.isCurrentFolderSpam = (this.spamDir !== '' && (
					presetName === 'spam' ||
					(filterInstance.getFilterFieldsValues() && filterInstance.getFilterFieldsValues()['DIR'] === this.spamDir)
				)
			);
			this.isCurrentFolderOutcome = (this.outcomeDir !== '' && (
					presetName === 'outcome' ||
					(filterInstance.getFilterFieldsValues() && filterInstance.getFilterFieldsValues()['DIR'] === this.outcomeDir)
				)
			);
		},
		getLastDir: function ()
		{
			return this.lastDir;
		},
		setLastDir: function ()
		{
			BX.onCustomEvent(window,'Mail::directoryChanged');
			this.lastDir = this.getCurrentFolder();
		},
		getCurrentFolder: function ()
		{
			var filter = this.getFilterInstance();
			return filter.getFilterFieldsValues()['DIR'];
		},
		/** The folder the actions of the list count and compare with: none in the favorites section. */
		getActionFolder: function ()
		{
			return this.favoritesSectionActive ? '' : this.getCurrentFolder();
		},
		updateMessageMailHrefList: function(messageHrefList, currentPage, enableNextPage)
		{
			const sliderData = BX.SidePanel.Instance.getTopSlider().getData();
			this.enableNextPage = enableNextPage ?? false;

			if (currentPage <= 1)
			{
				this.MESSAGE_MAIL_HREF_LIST = messageHrefList;

				return;
			}

			if (currentPage > 1)
			{
				const lastElement = this.MESSAGE_MAIL_HREF_LIST[this.MESSAGE_MAIL_HREF_LIST.length - 1];
				if (lastElement === messageHrefList[0])
				{
					this.MESSAGE_MAIL_HREF_LIST.pop();
				}

				this.MESSAGE_MAIL_HREF_LIST = [...this.MESSAGE_MAIL_HREF_LIST, ...messageHrefList];
				if (BX.SidePanel.Instance.getTopSlider() !== BX.SidePanel.Instance.getSliderByWindow(window))
				{
					sliderData.set('hrefList', this.MESSAGE_MAIL_HREF_LIST);
					sliderData.set('enableNextPage', this.enableNextPage);
				}
			}
		}
	};
})();
