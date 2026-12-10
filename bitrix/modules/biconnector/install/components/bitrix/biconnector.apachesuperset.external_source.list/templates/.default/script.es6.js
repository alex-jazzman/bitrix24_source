import { resolveErrorHtml } from 'biconnector.error-message';
import { EditableColumnManager } from 'biconnector.grid.editable-columns';
import { Reflection, Uri, Text, Loc, ajax as Ajax, Tag, Runtime } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { EventEmitter } from 'main.core.events';
import { FocusKeeper, bindDialogFocus } from 'biconnector.focus-keeper';
import { DialogA11y } from 'biconnector.dialog-a11y';
import { removeFilterValue } from './src/filter-values';
import 'ui.alerts';
import 'ui.forms';

type Props = {
	gridId: ?string,
	sourceTitleList: Object,
};

/**
 * @namespace BX.BIConnector
 */
class ExternalSourceManager
{
	#grid: BX.Main.grid;
	#filter: BX.Main.Filter;
	#sourceTitleList: Object;

	#datasetUrl: String = '/bi/table/';
	#isDatasetCreationOpening: boolean = false;
	#focusKeeper: FocusKeeper;

	constructor(props: Props)
	{
		this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
		this.#filter = BX.Main.filterManager.getById(props.gridId);
		this.#focusKeeper = new FocusKeeper({
			grid: this.#grid,
			getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
		});
		this.#focusKeeper.attach();
		this.#sourceTitleList = props.sourceTitleList ?? {};
		this.#initHints();
		this.#subscribeToEvents();

		EditableColumnManager.init(
			props.gridId,
			[
				{
					name: 'DESCRIPTION',
					saveEndpoint: 'biconnector.externalsource.source.updateComment',
					onValueCheck: () => true,
					onSave: () => {
						BX.UI.Notification.Center.notify({
							content: Text.encode(Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_COMMENT_UPDATED')),
						});
					},
				},
			],
		);
	}

	#subscribeToEvents()
	{
		EventEmitter.subscribe('Grid::updated', () => {
			this.#initHints();
		});

		EventEmitter.subscribe('SidePanel.Slider:onMessage', (event) => {
			const [messageEvent] = event.getData();
			const eventId = messageEvent.getEventId();
			if (eventId === 'BIConnector:ExternalConnectionGrid:reload')
			{
				this.#grid.reload();
			}
			else if (eventId === 'BIConnector:ExternalConnection:onConnectionSave')
			{
				// The slider of the connection closes after its save, or after the window that follows it.
				this.#focusKeeper.snapshot();
				this.#grid.reload();
				this.#focusKeeper.restoreAfterSlider();
			}
		});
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

	getGrid(): BX.Main.grid
	{
		return this.#grid;
	}

	getFilter(): BX.Main.Filter
	{
		return this.#filter;
	}

	handleCreatedByClick(ownerData: Object)
	{
		this.handleDatasetFilterChange({
			fieldId: 'CREATED_BY_ID',
			...ownerData,
		});
	}

	handleDatasetFilterChange(fieldData: Object)
	{
		const filterFieldsValues = this.getFilter().getFilterFieldsValues();
		let currentFilteredField = filterFieldsValues[fieldData.fieldId] ?? [];
		let currentFilteredFieldLabel = filterFieldsValues[`${fieldData.fieldId}_label`] ?? [];

		if (fieldData.IS_FILTERED)
		{
			({ values: currentFilteredField, labels: currentFilteredFieldLabel } = removeFilterValue(
				currentFilteredField,
				currentFilteredFieldLabel,
				fieldData.ID,
			));
		}
		else if (!currentFilteredField.includes(fieldData.ID))
		{
			currentFilteredField.push(fieldData.ID);
			currentFilteredFieldLabel.push(fieldData.TITLE);
		}

		const filterApi = this.getFilter().getApi();
		const filterToExtend = {};
		filterToExtend[fieldData.fieldId] = currentFilteredField;
		filterToExtend[`${fieldData.fieldId}_label`] = currentFilteredFieldLabel;

		this.#focusKeeper.snapshot('filter');
		filterApi.extendFilter(filterToExtend);
	}

	openSourceDetail(id: number, moduleId: string): void
	{
		// The server keys a source row by its id and its module: the sources of BI and CRM are numbered apart.
		this.#focusKeeper.setRowActionsTarget(`${Text.toInteger(id)}.${moduleId}`);
		let sliderLink = '';
		let sliderWidth = 0;

		if (moduleId === 'BI')
		{
			sliderLink = new Uri(`/bitrix/components/bitrix/biconnector.externalconnection/slider.php?sourceId=${id}`);
			sliderWidth = 564;
		}
		else if (moduleId === 'CRM')
		{
			sliderLink = new Uri(`/crm/tracking/source/edit/${id}/`);
			sliderWidth = 900;
		}
		else
		{
			return;
		}

		BX.SidePanel.Instance.open(
			sliderLink.toString(),
			{
				width: sliderWidth,
				allowChangeHistory: false,
				cacheable: false,
				events: {
					onClose: BX.BIConnector.TrackingAnalyticsHandler.handleSliderClose,
				},
			},
		);
	}

	openDatasetCreation(id: number, type: string): void
	{
		if (this.#isDatasetCreationOpening)
		{
			return;
		}

		this.#isDatasetCreationOpening = true;
		Runtime.loadExtension('biconnector.dataset-import-v2')
			.then((exports) => {
				exports.Slider.open(type, 0, {
					connectionId: id,
					connectionType: type,
				});
			})
			.catch(() => {
				BX.UI.Notification.Center.notify({
					content: Text.encode(Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_OPEN_DATASET_CREATION_ERROR')),
				});
			})
			.finally(() => {
				this.#isDatasetCreationOpening = false;
			})
		;
	}

	openCreateSourceSlider()
	{
		const sliderLink = new Uri('/bitrix/components/bitrix/biconnector.apachesuperset.source.connect.list/slider.php');

		BX.SidePanel.Instance.open(
			sliderLink.toString(),
			{
				width: 900,
				allowChangeHistory: false,
				cacheable: false,
			},
		);
	}

	changeActivitySource(id: number, moduleId: string)
	{
		Ajax.runAction('biconnector.externalsource.source.changeActivity', {
			data: {
				id,
				moduleId,
			},
		})
			.then(() => {
				this.getGrid().reload();
			})
			.catch((response) => {
				this.#notifyError(
					response,
					Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_CHANGE_ACTIVITY_ERROR'),
				);
			})
		;
	}

	deleteSource(id: number, moduleId: string)
	{
		// The server keys a source row by its id and its module: the sources of BI and CRM are numbered apart.
		const opener = this.#grid.getRows().getById(`${Text.toInteger(id)}.${moduleId}`)?.getActionsButton() ?? null;

		Ajax.runAction('biconnector.externalsource.source.validateBeforeDelete', {
			data: {
				id,
				moduleId,
			},
		})
			.then(() => {
				this.#showDeleteSourcePopup(id, moduleId, opener);
			})
			.catch((response) => {
				if (response.errors?.some(({ code }) => code === 409))
				{
					const tableCount = response.errors.find(({ code }) => code === 409)?.customData?.tableCount ?? 0;
					this.#getDeleteSourceWithDatasetDialog(id, tableCount, opener).show();

					return;
				}

				this.#notifyError(
					response,
					Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_ERROR'),
				);
			})
		;
	}

	#showDeleteSourcePopup(id: number, moduleId: string, opener: ?HTMLElement = null)
	{
		const confirmButton = new Button({
			color: AirButtonStyle.FILLED,
			useAirDesign: true,
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_CAPTION_YES'),
			onclick: (button) => {
				button.setWaiting();
				Ajax.runAction('biconnector.externalsource.source.delete', {
					data: {
						id,
						moduleId,
					},
				})
					.then(() => {
						this.#focusKeeper.snapshot();
						this.getGrid().reload();
						messageBox.hide();
					})
					.catch((response) => {
						messageBox.hide();
						this.#notifyError(
							response,
							Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_ERROR'),
						);
					})
				;
			},
		});

		const cancelButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_CAPTION_NO'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			useAirDesign: true,
			onclick: () => messageBox.hide(),
		});
		const contentNode = this.#getDeleteSourcePopupContent();
		const messageBox = new Dialog({
			content: contentNode,
			centerButtons: [
				confirmButton,
				cancelButton,
			],
			hasOverlay: true,
		});

		bindDialogFocus(messageBox, this.#focusKeeper, {
			getNode: () => confirmButton.getContainer(),
			opener,
		});
		// The window has no title: its question in the content is its name. The deletion cannot be undone,
		// so the window starts on the safe answer.
		this.#bindDialogA11y(messageBox, contentNode, () => cancelButton.getContainer(), { labelNode: () => contentNode });
		messageBox.show();
	}

	/**
	 * The keeper of the focus binds the window first and returns the focus itself: the window names itself,
	 * keeps Tab inside and fits a narrow screen.
	 */
	#bindDialogA11y(
		dialog: Dialog,
		contentNode: HTMLElement,
		initialFocus: () => ?HTMLElement,
		options: Object = {},
	): DialogA11y
	{
		return DialogA11y.bind(dialog, contentNode, {
			...options,
			initialFocus,
			restoreTarget: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
			narrow: true,
		});
	}

	#getDeleteSourcePopupContent(): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-delete-source-popup-content">
				${Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_TITLE')}
			</div>
		`;
	}

	#getDeleteSourceWithDatasetDialog(id: number, tableCount: number, opener: ?HTMLElement = null): Dialog
	{
		// The datasets open in a slider of their own, which takes the focus: the list does not pull it back.
		let isLeaving = false;
		let dialogA11y: ?DialogA11y = null;

		const confirmButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_OK_CAPTION_MSGVER_1'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			onclick: () => {
				isLeaving = true;
				dialogA11y?.skipRestore();
				deleteSourcePopupInstance.hide();
				this.#openDatasetSlider(id);
			},
		});

		const contentNode = this.#getDeleteSourceWithDatasetDialogContent(tableCount);
		const deleteSourcePopupInstance = new Dialog({
			title: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_TITLE_MSGVER_1'),
			content: contentNode,
			centerButtons: [
				confirmButton,
				new Button({
					text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_CANCEL_CAPTION'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => deleteSourcePopupInstance.hide(),
				}),
			],
			hasOverlay: true,
			width: 446,
		});

		bindDialogFocus(deleteSourcePopupInstance, this.#focusKeeper, {
			getNode: () => confirmButton.getContainer(),
			opener,
			shouldRestore: () => !isLeaving,
		});
		dialogA11y = this.#bindDialogA11y(deleteSourcePopupInstance, contentNode, () => confirmButton.getContainer());

		return deleteSourcePopupInstance;
	}

	#getDeleteSourceWithDatasetDialogContent(tableCount: number): HTMLElement
	{
		const countText = tableCount > 0
			? Loc.getMessagePlural(
				'BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_TABLE_COUNT',
				tableCount,
				{ '#COUNT#': tableCount },
			)
			: ''
		;

		const text = [
			countText,
			Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_DESCRIPTION_MSGVER_1'),
		].filter(Boolean).join(' ');

		return Tag.render`
			<div class="biconnector-delete-source-with-dataset-dialog-content">${Text.encode(text)}</div>
		`;
	}

	#openDatasetSlider(id: number): void
	{
		BX.SidePanel.Instance.open(
			this.#datasetUrl,
			{
				allowChangeHistory: false,
				cacheable: false,
				events: {
					onOpenComplete: (event) => {
						const slider = event.getSlider ? event.getSlider() : BX.SidePanel.Instance.getTopSlider();

						if (!slider)
						{
							return;
						}

						const sliderWindow = slider.getWindow();
						const tryApplyFilter = () => {
							if (
								sliderWindow
								&& sliderWindow.BX
								&& sliderWindow.BX.Main
								&& sliderWindow.BX.Main.filterManager
							)
							{
								const filter = sliderWindow.BX.Main.filterManager.getById('biconnector_superset_external_dataset_grid');
								if (filter && (filter instanceof sliderWindow.BX.Main.Filter))
								{
									const filterApi = filter.getApi();
									filterApi.setFields({
										'SOURCE.ID': String(id),
										'SOURCE.ID_label': this.#sourceTitleList[id],
									});
									filterApi.apply();

									return;
								}
							}
							setTimeout(tryApplyFilter, 100);
						};
						tryApplyFilter();
					},
				},
			},
		);
	}

	#notifyError(response: Object, fallbackMessage: string): void
	{
		BX.UI.Notification.Center.notify({
			content: resolveErrorHtml(response, fallbackMessage),
		});
	}
}

Reflection.namespace('BX.BIConnector').ExternalSourceManager = ExternalSourceManager;
