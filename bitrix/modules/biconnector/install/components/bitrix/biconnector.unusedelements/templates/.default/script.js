/* eslint-disable */
(function (biconnector_errorMessage, main_core, main_core_events, ui_dialogs_messagebox, biconnector_focusKeeper) {
	'use strict';

	/**
	 * main.ui.grid keeps the data of a row it has read once, and on a reload the rows come before their data:
	 * a row read in between would give the element that stood in its place before.
	 */
	const collectElementsToDelete = rows => {
		return rows.map(row => {
			row.resetEditData();
			const rowData = row.getEditData();
			return {
				elementId: rowData.EXTERNAL_ID,
				elementType: rowData.TYPE
			};
		});
	};

	/**
	 * main.ui.grid names the row menu by the id of the row; the name of the element tells the rows apart.
	 */
	const labelRowActionButtons = rows => {
		for (const row of rows) {
			const title = row.getEditData()?.TITLE;
			const button = row.getActionsButton();
			if (title && button) {
				button.setAttribute('aria-label', main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_ROW_ACTIONS_ARIA', {
					'#TITLE#': title
				}) ?? '');
			}
		}
	};

	/**
	 * main before 26.1100.0 sends BX.Main.grid:paramsUpdated without the grid: it counts as an update of this grid.
	 */
	const isParamsUpdateOf = (updatedGrid, grid) => {
		return !updatedGrid || updatedGrid === grid;
	};

	/**
	 * @namespace BX.BIConnector
	 */
	class UnusedElementsGridManager {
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
			this.#initHints();
			this.#labelActionButtons();
			this.#subscribeToEvents();
		}
		#labelActionButtons() {
			labelRowActionButtons(this.#grid?.getRows().getBodyChild() ?? []);
		}
		#initHints() {
			const manager = BX.UI.Hint.createInstance({
				popupParameters: {
					autoHide: true
				}
			});
			manager.init(this.#grid.getContainer());
		}
		#subscribeToEvents() {
			main_core_events.EventEmitter.subscribe('Grid::updated', () => {
				this.#initHints();
			});
			// The rows of a reload come before their data: read on Grid::updated, a row would keep the data of the row
			// that stood in its place before.
			main_core_events.EventEmitter.subscribe('BX.Main.grid:paramsUpdated', event => {
				const [grid] = event.getData();
				if (isParamsUpdateOf(grid, this.#grid)) {
					this.#labelActionButtons();
				}
			});
		}
		deleteElement(elements) {
			// The item of the menu of a row runs the delete: the focus comes back to «...» of the row, or to its neighbour.
			this.#focusKeeper.setRowActionsTargetFromShownMenu();
			let popupTitle = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TITLE_SINGLE');
			let popupText = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TEXT_SINGLE');
			let deleteErrorMessage = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_DELETE_ERROR_SINGLE');
			if (elements.length > 1) {
				popupTitle = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TITLE');
				popupText = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TEXT');
				deleteErrorMessage = main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_DELETE_ERROR');
			}
			const messageBox = new ui_dialogs_messagebox.MessageBox({
				title: popupTitle,
				message: popupText,
				maxWidth: 300,
				minWidth: 300,
				buttons: [new BX.UI.Button({
					color: BX.UI.Button.Color.DANGER,
					text: main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_BUTTON_YES'),
					onclick: button => {
						button.setWaiting();
						main_core.ajax.runComponentAction('bitrix:biconnector.unusedelements', 'delete', {
							mode: 'class',
							data: {
								elements
							}
						}).then(() => {
							this.#focusKeeper.snapshot();
							this.#grid.reload();
							messageBox.close();
						}).catch(response => {
							messageBox.close();
							this.#notifyError(response, deleteErrorMessage);
						});
					}
				}), new BX.UI.CancelButton({
					text: main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_BUTTON_NO'),
					onclick: () => messageBox.close()
				})]
			});
			const popup = messageBox.getPopupWindow();
			popup.subscribe('onAfterClose', () => {
				this.#focusKeeper.restore('dialog', popup.getPopupContainer());
			});
			messageBox.show();
		}

		// noinspection JSUnusedGlobalSymbols
		openElement(openUrl) {
			this.#grid.tableFade();
			main_core.ajax.runComponentAction('bitrix:biconnector.unusedelements', 'getOpenUrl', {
				mode: 'class',
				data: {
					openUrl
				}
			}).then(response => {
				const link = response.data;
				if (link) {
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			}).catch(response => {
				this.#notifyError(response, main_core.Loc.getMessage('BI_UNUSED_ELEMENTS_OPEN_ERROR'));
				this.#grid.tableUnfade();
			});
		}

		// noinspection JSUnusedGlobalSymbols
		deleteSelectedElements() {
			const selectedElements = this.#grid.getRows().getSelected();
			// The rows go away with the delete: the focus comes to the row after the first of them, or to the search.
			if (selectedElements.length > 0) {
				this.#focusKeeper.setRowActionsTarget(String(selectedElements[0].getId()));
			}
			this.deleteElement(collectElementsToDelete(selectedElements));
		}
		#notifyError(response, fallbackMessage) {
			BX.UI.Notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, fallbackMessage)
			});
		}
	}
	main_core.Reflection.namespace('BX.BIConnector').UnusedElementsGridManager = UnusedElementsGridManager;

})(BX.BIConnector, BX, BX.Event, BX.UI.Dialogs, BX.BIConnector);
//# sourceMappingURL=script.js.map
