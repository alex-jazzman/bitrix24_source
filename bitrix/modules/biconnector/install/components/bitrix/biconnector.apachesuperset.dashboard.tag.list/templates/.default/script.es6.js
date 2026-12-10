import { resolveErrorHtml } from 'biconnector.error-message';
import { EditableColumnManager } from 'biconnector.grid.editable-columns';
import { Loc, Reflection, Text, ajax as Ajax } from 'main.core';
import { UI } from 'ui.notification';
import { MessageBox } from 'ui.dialogs.messagebox';
import { SidePanel } from 'main.sidepanel';
import { FocusKeeper } from 'biconnector.focus-keeper';
import 'ui.alerts';

type Props = {
	gridId: ?string,
};

class SupersetDashboardTagGridManager
{
	#grid: BX.Main.grid;
	#filter: ?BX.Main.Filter;
	#focusKeeper: FocusKeeper;

	constructor(props: Props)
	{
		this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
		this.#filter = BX.Main.filterManager?.getById(props.gridId) ?? null;
		this.#focusKeeper = new FocusKeeper({
			grid: this.#grid,
			getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
		});
		this.#focusKeeper.attach();

		EditableColumnManager.init(
			props.gridId,
			[
				{
					name: 'TITLE',
					saveEndpoint: 'biconnector.dashboardTag.rename',
					onValueCheck: (newValue) => {
						if (newValue.trim() === '')
						{
							UI.Notification.Center.notify({
								content: Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_TITLE_ERROR_EMPTY'),
							});

							return false;
						}

						return true;
					},
					onSave: (rowId, newValue) => {
						const msg = Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_RENAME_TITLE_SUCCESS', {
							'#NEW_TITLE#': Text.encode(newValue),
						});

						UI.Notification.Center.notify({
							content: msg,
						});

						this.#sendChangeEventMessage(rowId, newValue);
					},
				},
			],
		);
	}

	getGrid(): BX.Main.grid
	{
		return this.#grid;
	}

	deleteTag(tagId: number): void
	{
		const grid = this.getGrid();
		const row = grid.getRows().getById(tagId);
		const count = row.getEditData().DASHBOARD_COUNT;
		// The deleted row hands the focus to «...» of its neighbour, or to the search when no row is left.
		this.#focusKeeper.setRowActionsTarget(String(tagId));
		if (!count)
		{
			this.#delete(tagId);

			return;
		}

		const messageBox = MessageBox.confirm(
			Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_POPUP'),
			() => {
				this.#delete(tagId);
				messageBox.close();
			},
			Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_POPUP_YES'),
		);
		const popup = messageBox.getPopupWindow();
		popup.subscribe('onAfterClose', () => {
			this.#focusKeeper.restore('dialog', popup.getPopupContainer());
		});
	}

	#delete(tagId: number): Promise
	{
		return Ajax.runAction('biconnector.dashboardTag.delete', {
			data: {
				id: tagId,
			},
		})
			.then(() => {
				this.#focusKeeper.snapshot();
				this.getGrid().removeRow(tagId, null, null, () => {
					this.#sendDeleteEventMessage(tagId);
				});
				const msg = Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_SUCCESS');

				UI.Notification.Center.notify({
					content: msg,
				});
			})
			.catch((response) => {
				UI.Notification.Center.notify({
					content: resolveErrorHtml(
						response,
						Loc.getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_TAG_LIST_DELETE_ERROR'),
					),
				});
			})
		;
	}

	#sendChangeEventMessage(tagId: number, title: number): void
	{
		if (SidePanel.Instance)
		{
			SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardTagGrid:onTagChange', { tagId, title });
		}
	}

	#sendDeleteEventMessage(tagId: number): void
	{
		if (SidePanel.Instance)
		{
			SidePanel.Instance.postMessage(window, 'BIConnector.Superset.DashboardTagGrid:onTagDelete', { tagId });
		}
	}
}

Reflection.namespace('BX.BIConnector').SupersetDashboardTagGridManager = SupersetDashboardTagGridManager;
