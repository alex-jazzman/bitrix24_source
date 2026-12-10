(function() {

	"use strict";

	/**
	 * @namespace BX.Disk
	 */
	BX.namespace("BX.Disk");

	/**
	 *
	 * @param {object} parameters
	 * @constructor
	 */
	BX.Disk.FileHistoryComponent = function(parameters)
	{
		this.layout = {};
		this.object = parameters.object;
		this.isViewByUnifiedLink = parameters.isViewByUnifiedLink || false;
		this.gridId = parameters.gridId;
		this.grid = BX.Main.gridManager.getById(this.gridId);

		this.bindEvents();
	};

	BX.Disk.FileHistoryComponent.prototype =
	{
		bindEvents: function ()
		{
			BX.bind(window, 'popstate', this.onPopState.bind(this));
		},

		onPopState: function (e)
		{
			var state = e.state;
			if (state && state.disk)
			{
				window.location.reload();
			}
		},

		openRestoreConfirm: function (parameters)
		{
			var name = parameters.object.name;
			var objectId = parameters.object.id;
			var versionId = parameters.version.id;
			var messageDescription = BX.message('DISK_FILE_HISTORY_VERSION_RESTORE_CONFIRM');
			var modalContent = BX.create('div');
			this.renderRestoreConfirmContent(modalContent, messageDescription, name);

			var self = this;
			var buttons = [
				new BX.PopupWindowCustomButton({
					text: BX.message('DISK_FILE_HISTORY_VERSION_RESTORE_BUTTON'),
					className: "ui-btn ui-btn-success",
					events: {
						click: function (e) {
							self.renderRestoreConfirmContent(modalContent, messageDescription, name);
							this.addClassName('ui-btn-clock');

							let restoreAction = 'disk.api.file.restoreFromVersion';

							let restoreData = {
								fileId: objectId,
								versionId: versionId,
							};

							if (self.isViewByUnifiedLink && BX.type.isStringFilled(self.object.uniqueCode))
							{
								restoreAction = 'disk.api.unifiedlinkactions.restoreFromVersion';

								restoreData = {
									uniqueCode: self.object.uniqueCode,
									versionId: versionId,
								};
							}

							BX.ajax.runAction(restoreAction, {
								analyticsLabel: 'file.history',
								data: restoreData,
							}).then(function (response) {
								BX.PopupWindowManager.getCurrentPopup().close();

								self.grid.instance.reload();

								var sliderByWindow = BX.SidePanel.Instance.getSliderByWindow(window);
								if (sliderByWindow)
								{
									BX.SidePanel.Instance.postMessageAll(window, 'Disk.File:onRestoredFromVersion', {
										fileId: objectId,
										versionId: versionId
									});
								}
							}, function (response) {
								this.removeClassName('ui-btn-clock');
								self.freezeRestoreConfirmContentWidth(modalContent);
								self.renderRestoreConfirmContent(
									modalContent,
									messageDescription,
									name,
									self.getErrorMessageFromResponse(response)
								);
							}.bind(this));
						}
					}
				}),
				new BX.PopupWindowCustomButton({
					text: BX.message('DISK_JS_BTN_CANCEL'),
					className: 'ui-btn ui-btn-link',
					events: {
						click: function (e) {
							BX.PopupWindowManager.getCurrentPopup().close();
						}
					}
				})
			];

			BX.Disk.modalWindow({
				modalId: 'bx-link-unlink-confirm',
				title: BX.message('DISK_FILE_HISTORY_VERSION_RESTORE_TITLE'),
				contentClassName: 'disk-popup-content',
				content: modalContent,
				buttons: buttons
			});
		},

		freezeRestoreConfirmContentWidth: function(container)
		{
			if (container.style.width)
			{
				return;
			}

			container.style.width = container.offsetWidth + 'px';
		},

		renderRestoreConfirmContent: function(container, messageDescription, name, errorMessage)
		{
			BX.cleanNode(container);
			BX.append(
				BX.create('span', {
					props: {
						className: 'disk-file-history-version-restore-message'
					},
					html: messageDescription.replace('#NAME#', BX.util.htmlspecialchars(name))
				}),
				container
			);

			if (errorMessage)
			{
				BX.append(
					BX.create('div', {
						props: {
							className: 'disk-file-history-version-restore-error'
						},
						text: errorMessage
					}),
					container
				);
			}
		},

		getErrorMessageFromResponse: function(response)
		{
			var errorMessage = this.getErrorMessageFromParsedResponse(response);
			if (errorMessage)
			{
				return errorMessage;
			}

			if (response && response.responseJSON)
			{
				errorMessage = this.getErrorMessageFromParsedResponse(response.responseJSON);
				if (errorMessage)
				{
					return errorMessage;
				}
			}

			var responseText = this.getResponseText(response);
			if (responseText)
			{
				var parsedResponse = this.parseAjaxResponse(responseText);
				errorMessage = this.getErrorMessageFromParsedResponse(parsedResponse);
				if (errorMessage)
				{
					return errorMessage;
				}

				return responseText;
			}

			return BX.message('DISK_JS_STATUS_ACTION_ERROR');
		},

		getErrorMessageFromParsedResponse: function(response)
		{
			if (!response)
			{
				return '';
			}

			if (response.message)
			{
				return response.message;
			}

			if (BX.type.isArray(response.errors))
			{
				for (var i = 0; i < response.errors.length; i++)
				{
					if (response.errors[i] && response.errors[i].message)
					{
						return response.errors[i].message;
					}
				}
			}

			return '';
		},

		getResponseText: function(response)
		{
			if (BX.type.isString(response))
			{
				return response.trim();
			}

			if (response && BX.type.isString(response.responseText))
			{
				return response.responseText.trim();
			}

			if (response && response.xhr && BX.type.isString(response.xhr.responseText))
			{
				return response.xhr.responseText.trim();
			}

			return '';
		},

		parseAjaxResponse: function(response)
		{
			try
			{
				return JSON.parse(response);
			}
			catch (error)
			{
				return null;
			}
		},

		openDeleteConfirm: function (parameters)
		{
			var name = parameters.object.name;
			var objectId = parameters.object.id;
			var versionId = parameters.version.id;
			var messageDescription = BX.message('DISK_FILE_HISTORY_VERSION_DELETE_VERSION_CONFIRM');

			var self = this;
			var buttons = [
				new BX.PopupWindowCustomButton({
					text: BX.message('DISK_FILE_HISTORY_VERSION_DELETE_VERSION_BUTTON'),
					className: "ui-btn ui-btn-success",
					events: {
						click: function (e) {
							this.addClassName('ui-btn-clock');

							let deleteAction = 'disk.api.version.delete';
							let deleteData = {
								versionId: versionId,
							};

							if (self.isViewByUnifiedLink && BX.type.isStringFilled(self.object.uniqueCode))
							{
								deleteAction = 'disk.api.unifiedlinkactions.deleteVersion';
								deleteData = {
									uniqueCode: self.object.uniqueCode,
									versionId: versionId,
								};
							}

							BX.ajax.runAction(deleteAction, {
								analyticsLabel: 'file.history',
								data: deleteData,
							}).then(function (response) {
								BX.PopupWindowManager.getCurrentPopup().close();

								self.grid.instance.reload();

								var sliderByWindow = BX.SidePanel.Instance.getSliderByWindow(window);
								if (sliderByWindow)
								{
									BX.SidePanel.Instance.postMessageAll(window, 'Disk.Version:onDeleted', {
										fileId: objectId,
										versionId: versionId
									});
								}
							});
						}
					}
				}),
				new BX.PopupWindowCustomButton({
					text: BX.message('DISK_JS_BTN_CANCEL'),
					className: 'ui-btn ui-btn-link',
					events: {
						click: function (e) {
							BX.PopupWindowManager.getCurrentPopup().close();
						}
					}
				})
			];

			BX.Disk.modalWindow({
				modalId: 'bx-link-unlink-confirm',
				title: BX.message('DISK_FILE_HISTORY_VERSION_DELETE_VERSION_TITLE'),
				contentClassName: 'disk-popup-content',
				content: messageDescription.replace('#NAME#', name),
				buttons: buttons
			});
		}
	};
})();
