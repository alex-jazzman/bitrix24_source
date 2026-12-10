'use strict';

BX.namespace('Recyclebin');

(function() {

	BX.Recyclebin.List = function() {
	};

	BX.Recyclebin.List.reloadTable = function() {
		var gridObject = BX.Main.gridManager.getById(BX.Recyclebin.List.gridId);
		var reloadParams = { apply_filter: 'Y', clear_nav: 'Y' };
		if (gridObject.hasOwnProperty('instance'))
		{
			gridObject.instance.reloadTable('POST', reloadParams);
		}
	};

	BX.Recyclebin.List.restore = function(recyclebinId, type)
	{
		BX.ajax.runComponentAction('bitrix:recyclebin.list', 'restore', {
			mode: 'ajax',
			data: {
				recyclebinId: recyclebinId
			}
		}).then(function(response) {
			BX.UI.Notification.Center.notify({
				content: BX.message('RECYCLEBIN_NOTIFY_RESTORE_'+type)
			});

			BX.Recyclebin.List.reloadTable();

		}, function(response) {
			BX.UI.Notification.Center.notify({
				content: response.errors[0].message
			});
		});
	};

	BX.Recyclebin.List.remove = function(recyclebinId, type)
	{
		BX.Recyclebin.confirm(BX.message('RECYCLEBIN_CONFIRM_REMOVE')).then(function(code) {
			BX.ajax.runComponentAction('bitrix:recyclebin.list', 'remove', {
				mode: 'ajax',
				data: {
					recyclebinId: recyclebinId
				}
			}).then(function(response) {
				BX.UI.Notification.Center.notify({
					content: BX.message('RECYCLEBIN_NOTIFY_REMOVE_' + type)
				});
				BX.Recyclebin.List.reloadTable();
			}, function(response) {
				BX.UI.Notification.Center.notify({
					content: response.errors[0].message
				});
			});
		});
	};

	BX.Recyclebin.List.restoreBatch = function(useBatchManager = false) {
		const { isAll, selectedRows } = this.getGridObjectBatchParams();

		if (useBatchManager)
		{
			const batchManager = BX.Recyclebin.DeletionManager.getInstance(this.gridId);

			if (!batchManager || batchManager.isRunning())
			{
				return;
			}

			batchManager.setMessages({
				textBefore: 'RECYCLEBIN_DM_PROGRESSBAR_TITLE_RESTORE',
				textAfter: 'RECYCLEBIN_DM_PROGRESSBAR_CANCEL',
				successCount: 'RECYCLEBIN_DM_PROGRESSBAR_SUCCESS_COUNT_RESTORE',
				failedCount: 'RECYCLEBIN_DM_PROGRESSBAR_FAILED_COUNT_RESTORE',
			});

			if (isAll)
			{
				batchManager.resetEntityIds();
			}
			else
			{
				batchManager.setEntityIds(selectedRows);
			}

			batchManager.executeRestore();

			return;
		}

		BX.ajax.runComponentAction('bitrix:recyclebin.list', 'restore', {
			mode: 'ajax',
			data: {
				recyclebinId: selectedRows,
				isAll: isAll
			}
		}).then(function(response) {
			BX.UI.Notification.Center.notify({
				content: BX.message('RECYCLEBIN_RESTORE_SUCCESS_MULTIPLE')
			});
			BX.Recyclebin.List.reloadTable();
		}, function(response) {
			BX.UI.Notification.Center.notify({
				content: response.errors[0].message
			});
		});
	};

	BX.Recyclebin.List.removeBatch = function(useBatchManager = false) {
		const { isAll, selectedRows } = this.getGridObjectBatchParams();

		if (useBatchManager)
		{
			const batchManager = BX.Recyclebin.DeletionManager.getInstance(this.gridId);

			if (!batchManager || batchManager.isRunning())
			{
				return;
			}

			batchManager.setMessages({
				textBefore: 'RECYCLEBIN_DM_PROGRESSBAR_TITLE_DELETION',
				textAfter: 'RECYCLEBIN_DM_PROGRESSBAR_CANCEL',
				successCount: 'RECYCLEBIN_DM_PROGRESSBAR_SUCCESS_COUNT_DELETION',
				failedCount: 'RECYCLEBIN_DM_PROGRESSBAR_FAILED_COUNT_DELETION',
			});

			if (isAll)
			{
				batchManager.resetEntityIds();
			}
			else
			{
				batchManager.setEntityIds(selectedRows);
			}

			batchManager.executeDelete();

			return;
		}

		BX.Recyclebin.confirm(BX.message('RECYCLEBIN_CONFIRM_REMOVE')).then(function(code) {
			BX.ajax.runComponentAction('bitrix:recyclebin.list', 'remove', {
				mode: 'ajax',
				data: {
					recyclebinId: selectedRows,
					isAll: isAll
				}
			}).then(function(response) {
				BX.UI.Notification.Center.notify({
					content: BX.message('RECYCLEBIN_DELETE_SUCCESS_MULTIPLE')
				});
				BX.Recyclebin.List.reloadTable();
			}, function(response) {
				BX.UI.Notification.Center.notify({
					content: response.errors[0].message
				});
			});
		});
	};

	BX.Recyclebin.List.getGridObjectBatchParams = function()
	{
		const gridObject = BX.Main.gridManager.getById(this.gridId).instance;

		const actionsPanel = gridObject.getActionsPanel();
		const isForAllChecked = actionsPanel.getForAllCheckbox() && actionsPanel.getForAllCheckbox().checked;
		const isAll = isForAllChecked ? 1 : 0;
		const selectedRows = gridObject.getRows().getSelectedIds();

		return {
			isAll,
			selectedRows,
		};
	};

	BX.Recyclebin.List.showLimit = function(featureId)
	{
		BX.Runtime.loadExtension('ui.info-helper')
			.then(({ FeaturePromotersRegistry }) => {
				if (FeaturePromotersRegistry)
				{
					FeaturePromotersRegistry.getPromoter({
						featureId,
						bindElement: null,
					}).show();
				}
			})
		;
	};

	BX.Recyclebin.confirm = function(body, callback, params)
	{
		if(!BX.type.isFunction(callback))
		{
			callback = BX.DoNothing;
		}

		params = params || {};
		params.ctx = params.ctx || this;

		var p = new BX.Promise(null, params.ctx);

		if(BX.Recyclebin.confirmPopup == null)
		{
			BX.Recyclebin.confirmPopup = new BX.PopupWindow(
				"recyclebin-confirm-popup",
				null,
				{
					zIndex : 22000,
					overlay : { opacity: 50 },
					content : '',
					autoHide   : false,
					closeByEsc: false,
					minWidth: 300,
					className: 'recyclebin-confirm-popup',
				}
			);
		}

		var disposable = params.isDisposable && params.id;
		var cb = null;
		var buttonSet = params.buttonSet || [
			{text: BX.message('JS_CORE_WINDOW_CONTINUE'), type: 'green', code: 'continue', default: true}
		];

		var buttons = [];
		buttonSet.forEach(function(button){

			(function(buttons, button, params, disposable, callback){
				buttons.push(new BX.PopupWindowButton({
					text: button.text,
					className: button.type == 'red' ? 'popup-window-button-decline' : 'popup-window-button-accept',
					events: {
						click: function () {

							callback.apply(params.ctx, [true]);
							this.popupWindow.close();

							if (disposable && BX('bx-recyclebin-disposable-' + params.id).checked) {
								BX.Tasks.Util.hintManager.disable(params.id);
							}

							p.fulfill(button.code);

							// delete(params);
						}
					}
				}));
			})(buttons, button, params, disposable, callback);
		});

		buttons.push(new BX.PopupWindowButtonLink({
			text: BX.message('JS_CORE_WINDOW_CANCEL'),
			events : {
				click : function(){
					callback.apply(params.ctx, [false]);
					this.popupWindow.close();

					p.reject();

					// delete(params);
				}
			}
		}));

		// each time "callback" variable will be different, so we can not cache buttons
		BX.Recyclebin.confirmPopup.setButtons(buttons);

		if(typeof params.title != 'undefined')
		{
			// this feature does not work due to limitations of PopupWindow
			BX.Recyclebin.confirmPopup.setTitleBar(BX.type.isElementNode(params.title) ? params.title : BX.create('div', {
				html: params.title
			}));
		}
		body = BX.create(
			'div',
			{
				style: {padding: '16px 12px', maxWidth: '400px', maxHeight: '400px', overflow: 'hidden'},
				html : BX.type.isElementNode(body) ? body.outerHTML : body.toString()
			}
		);
		if(cb)
		{
			BX.append(cb, body);
		}

		BX.Recyclebin.confirmPopup.setContent(body.outerHTML);
		BX.Recyclebin.confirmPopup.show();

		return p;
	};

	BX.Recyclebin.getTotalCount = function() {
		if (this.getTotalCountProceed)
		{
			return;
		}
		this.getTotalCountProceed = true;
		var container = document.getElementById('recyclebin_row_count_wrapper');

		var button = container.querySelector('a');
		if (button)
		{
			button.style.display = 'none';
		}

		var loader = container.querySelector('.recyclebin-circle-loader-circular');
		if (loader)
		{
			loader.style.display = 'inline';
		}

		BX.ajax.runComponentAction('bitrix:recyclebin.list', 'getTotalCount', {
			mode: 'class',
			data: {},
		}).then(function(response) {
				var loader = container.querySelector('.recyclebin-circle-loader-circular');
				if (loader)
				{
					loader.style.display = 'none';
				}
				if (response.data)
				{
					response.data = (typeof response.data == 'number') ? response.data : 0;
					var button = container.querySelector('a');
					if (button)
					{
						button.remove();
					}
					container.append(response.data);
				}
				this.getTotalCountProceed = false;
			}.bind(this),
		).catch(
			function(response) {
				if (response.errors)
				{
					alert(response.errors);
				}
				this.getTotalCountProceed = false;
			}.bind(this),
		);
	};
}).call(this);
