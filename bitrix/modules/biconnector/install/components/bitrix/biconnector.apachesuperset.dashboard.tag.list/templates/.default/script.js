/* eslint-disable */
(function (biconnector_errorMessage, biconnector_grid_editableColumns, main_core, ui_notification, ui_dialogs_messagebox, main_sidepanel, biconnector_focusKeeper) {
	'use strict';

	class SupersetDashboardTagGridManager {
		#grid;
		#filter;
		#focusKeeper;
		constructor(props) {
			this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
			this.#filter = BX.Main.filterManager?.getById(props.gridId) ?? null;
			this.#focusKeeper = new biconnector_focusKeeper.FocusKeeper({
				grid: this.#grid,
				getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null
			});
			this.#focusKeeper.attach();
			biconnector_grid_editableColumns.EditableColumnManager.init(props.gridId, [{
				name: 'TITLE',
				saveEndpoint: 'biconnector.dashboardTag.rename',
				onValueCheck: newValue => {
					if (newValue.trim() === '') {
						ui_notification.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_TITLE_ERROR_EMPTY')
						});
						return false;
					}
					return true;
				},
				onSave: (rowId, newValue) => {
					const msg = main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_RENAME_TITLE_SUCCESS', {
						'#NEW_TITLE#': main_core.Text.encode(newValue)
					});
					ui_notification.UI.Notification.Center.notify({
						content: msg
					});
					this.#sendChangeEventMessage(rowId, newValue);
				}
			}]);
		}
		getGrid() {
			return this.#grid;
		}
		deleteTag(tagId) {
			const grid = this.getGrid();
			const row = grid.getRows().getById(tagId);
			const count = row.getEditData().DASHBOARD_COUNT;
			// The deleted row hands the focus to «...» of its neighbour, or to the search when no row is left.
			this.#focusKeeper.setRowActionsTarget(String(tagId));
			if (!count) {
				this.#delete(tagId);
				return;
			}
			const messageBox = ui_dialogs_messagebox.MessageBox.confirm(main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_POPUP'), () => {
				this.#delete(tagId);
				messageBox.close();
			}, main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_POPUP_YES'));
			const popup = messageBox.getPopupWindow();
			popup.subscribe('onAfterClose', () => {
				this.#focusKeeper.restore('dialog', popup.getPopupContainer());
			});
		}
		#delete(tagId) {
			return main_core.ajax.runAction('biconnector.dashboardTag.delete', {
				data: {
					id: tagId
				}
			}).then(() => {
				this.#focusKeeper.snapshot();
				this.getGrid().removeRow(tagId, null, null, () => {
					this.#sendDeleteEventMessage(tagId);
				});
				const msg = main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_SUCCESS');
				ui_notification.UI.Notification.Center.notify({
					content: msg
				});
			}).catch(response => {
				ui_notification.UI.Notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_ERROR'))
				});
			});
		}
		#sendChangeEventMessage(tagId, title) {
			if (main_sidepanel.SidePanel.Instance) {
				main_sidepanel.SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardTagGrid:onTagChange', {
					tagId,
					title
				});
			}
		}
		#sendDeleteEventMessage(tagId) {
			if (main_sidepanel.SidePanel.Instance) {
				main_sidepanel.SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardTagGrid:onTagDelete', {
					tagId
				});
			}
		}
	}
	main_core.Reflection.namespace('BX.BIConnector').SupersetDashboardTagGridManager = SupersetDashboardTagGridManager;

})(BX.BIConnector, BX.BIConnector.Grid, BX, BX.UI.Notification, BX.UI.Dialogs, BX.SidePanel, BX.BIConnector);
//# sourceMappingURL=script.js.map
