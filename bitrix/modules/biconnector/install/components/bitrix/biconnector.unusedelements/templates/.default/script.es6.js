import { resolveErrorHtml } from 'biconnector.error-message';
import { ajax as Ajax, Loc, Reflection } from 'main.core';
import { EventEmitter } from 'main.core.events';
import type { BaseEvent } from 'main.core.events';
import { MessageBox } from 'ui.dialogs.messagebox';
import { FocusKeeper } from 'biconnector.focus-keeper';

import { collectElementsToDelete } from './src/elements-to-delete';
import type { ElementToDelete } from './src/elements-to-delete';
import { isParamsUpdateOf, labelRowActionButtons } from './src/row-actions';

/**
 * @namespace BX.BIConnector
 */
class UnusedElementsGridManager
{
	#grid: BX.Main.grid;
	#filter: ?BX.Main.Filter;
	#focusKeeper: FocusKeeper;

	constructor(props)
	{
		this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
		this.#filter = BX.Main.filterManager?.getById(props.gridId) ?? null;
		this.#focusKeeper = new FocusKeeper({
			grid: this.#grid,
			getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
		});
		this.#focusKeeper.attach();
		this.#initHints();
		this.#labelActionButtons();
		this.#subscribeToEvents();
	}

	#labelActionButtons(): void
	{
		labelRowActionButtons(this.#grid?.getRows().getBodyChild() ?? []);
	}

	#initHints(): void
	{
		const manager = BX.UI.Hint.createInstance({
			popupParameters: {
				autoHide: true,
			},
		});
		manager.init(this.#grid.getContainer());
	}

	#subscribeToEvents(): void
	{
		EventEmitter.subscribe('Grid::updated', () => {
			this.#initHints();
		});
		// The rows of a reload come before their data: read on Grid::updated, a row would keep the data of the row
		// that stood in its place before.
		EventEmitter.subscribe('BX.Main.grid:paramsUpdated', (event: BaseEvent) => {
			const [grid] = event.getData();
			if (isParamsUpdateOf(grid, this.#grid))
			{
				this.#labelActionButtons();
			}
		});
	}

	deleteElement(elements: ElementToDelete[])
	{
		// The item of the menu of a row runs the delete: the focus comes back to «...» of the row, or to its neighbour.
		this.#focusKeeper.setRowActionsTargetFromShownMenu();
		let popupTitle = Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TITLE_SINGLE');
		let popupText = Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TEXT_SINGLE');
		let deleteErrorMessage = Loc.getMessage('BI_UNUSED_ELEMENTS_DELETE_ERROR_SINGLE');
		if (elements.length > 1)
		{
			popupTitle = Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TITLE');
			popupText = Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_TEXT');
			deleteErrorMessage = Loc.getMessage('BI_UNUSED_ELEMENTS_DELETE_ERROR');
		}
		const messageBox = new MessageBox({
			title: popupTitle,
			message: popupText,
			maxWidth: 300,
			minWidth: 300,
			buttons: [
				new BX.UI.Button({
					color: BX.UI.Button.Color.DANGER,
					text: Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_BUTTON_YES'),
					onclick: (button) => {
						button.setWaiting();
						Ajax.runComponentAction('bitrix:biconnector.unusedelements', 'delete', {
							mode: 'class',
							data: {
								elements,
							},
						})
							.then(() => {
								this.#focusKeeper.snapshot();
								this.#grid.reload();
								messageBox.close();
							})
							.catch((response) => {
								messageBox.close();
								this.#notifyError(response, deleteErrorMessage);
							});
					},
				}),
				new BX.UI.CancelButton({
					text: Loc.getMessage('BI_UNUSED_ELEMENTS_POPUP_DELETE_BUTTON_NO'),
					onclick: () => messageBox.close(),
				}),
			],
		});

		const popup = messageBox.getPopupWindow();
		popup.subscribe('onAfterClose', () => {
			this.#focusKeeper.restore('dialog', popup.getPopupContainer());
		});
		messageBox.show();
	}

	// noinspection JSUnusedGlobalSymbols
	openElement(openUrl: string)
	{
		this.#grid.tableFade();
		Ajax.runComponentAction('bitrix:biconnector.unusedelements', 'getOpenUrl', {
			mode: 'class',
			data: {
				openUrl,
			},
		})
			.then((response) => {
				const link = response.data;
				if (link)
				{
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			})
			.catch((response) => {
				this.#notifyError(response, Loc.getMessage('BI_UNUSED_ELEMENTS_OPEN_ERROR'));
				this.#grid.tableUnfade();
			});
	}

	// noinspection JSUnusedGlobalSymbols
	deleteSelectedElements()
	{
		const selectedElements = this.#grid.getRows().getSelected();
		// The rows go away with the delete: the focus comes to the row after the first of them, or to the search.
		if (selectedElements.length > 0)
		{
			this.#focusKeeper.setRowActionsTarget(String(selectedElements[0].getId()));
		}

		this.deleteElement(collectElementsToDelete(selectedElements));
	}

	#notifyError(response: Object, fallbackMessage: string): void
	{
		BX.UI.Notification.Center.notify({
			content: resolveErrorHtml(response, fallbackMessage),
		});
	}
}

Reflection.namespace('BX.BIConnector').UnusedElementsGridManager = UnusedElementsGridManager;
