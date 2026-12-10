/* eslint-disable */
(function (biconnector_errorMessage, biconnector_grid_editableColumns, main_core, ui_buttons, ui_system_dialog, main_core_events, biconnector_focusKeeper, biconnector_dialogA11y) {
	'use strict';

	/**
	 * Values and labels of a filter field are parallel arrays, so the label goes by the value position:
	 * a label saved before an update may differ from the current title.
	 */
	function removeFilterValue(values, labels, id) {
		const isKept = value => parseInt(value, 10) !== id;
		const keptLabels = labels.length === values.length ? labels.filter((label, index) => isKept(values[index])) : labels;
		return {
			values: values.filter(value => isKept(value)),
			labels: keptLabels
		};
	}

	/**
	 * @namespace BX.BIConnector
	 */
	class ExternalSourceManager {
		#grid;
		#filter;
		#sourceTitleList;
		#datasetUrl = '/bi/table/';
		#isDatasetCreationOpening = false;
		#focusKeeper;
		constructor(props) {
			this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
			this.#filter = BX.Main.filterManager.getById(props.gridId);
			this.#focusKeeper = new biconnector_focusKeeper.FocusKeeper({
				grid: this.#grid,
				getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null
			});
			this.#focusKeeper.attach();
			this.#sourceTitleList = props.sourceTitleList ?? {};
			this.#initHints();
			this.#subscribeToEvents();
			biconnector_grid_editableColumns.EditableColumnManager.init(props.gridId, [{
				name: 'DESCRIPTION',
				saveEndpoint: 'biconnector.externalsource.source.updateComment',
				onValueCheck: () => true,
				onSave: () => {
					BX.UI.Notification.Center.notify({
						content: main_core.Text.encode(main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_COMMENT_UPDATED'))
					});
				}
			}]);
		}
		#subscribeToEvents() {
			main_core_events.EventEmitter.subscribe('Grid::updated', () => {
				this.#initHints();
			});
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', event => {
				const [messageEvent] = event.getData();
				const eventId = messageEvent.getEventId();
				if (eventId === 'BIConnector:ExternalConnectionGrid:reload') {
					this.#grid.reload();
				} else if (eventId === 'BIConnector:ExternalConnection:onConnectionSave') {
					// The slider of the connection closes after its save, or after the window that follows it.
					this.#focusKeeper.snapshot();
					this.#grid.reload();
					this.#focusKeeper.restoreAfterSlider();
				}
			});
		}
		#initHints() {
			const manager = BX.UI.Hint.createInstance({
				popupParameters: {
					autoHide: true
				}
			});
			manager.init(this.#grid.getContainer());
		}
		getGrid() {
			return this.#grid;
		}
		getFilter() {
			return this.#filter;
		}
		handleCreatedByClick(ownerData) {
			this.handleDatasetFilterChange({
				fieldId: 'CREATED_BY_ID',
				...ownerData
			});
		}
		handleDatasetFilterChange(fieldData) {
			const filterFieldsValues = this.getFilter().getFilterFieldsValues();
			let currentFilteredField = filterFieldsValues[fieldData.fieldId] ?? [];
			let currentFilteredFieldLabel = filterFieldsValues[`${fieldData.fieldId}_label`] ?? [];
			if (fieldData.IS_FILTERED) {
				({
					values: currentFilteredField,
					labels: currentFilteredFieldLabel
				} = removeFilterValue(currentFilteredField, currentFilteredFieldLabel, fieldData.ID));
			} else if (!currentFilteredField.includes(fieldData.ID)) {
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
		openSourceDetail(id, moduleId) {
			// The server keys a source row by its id and its module: the sources of BI and CRM are numbered apart.
			this.#focusKeeper.setRowActionsTarget(`${main_core.Text.toInteger(id)}.${moduleId}`);
			let sliderLink = '';
			let sliderWidth = 0;
			if (moduleId === 'BI') {
				sliderLink = new main_core.Uri(`/bitrix/components/bitrix/biconnector.externalconnection/slider.php?sourceId=${id}`);
				sliderWidth = 564;
			} else if (moduleId === 'CRM') {
				sliderLink = new main_core.Uri(`/crm/tracking/source/edit/${id}/`);
				sliderWidth = 900;
			} else {
				return;
			}
			BX.SidePanel.Instance.open(sliderLink.toString(), {
				width: sliderWidth,
				allowChangeHistory: false,
				cacheable: false,
				events: {
					onClose: BX.BIConnector.TrackingAnalyticsHandler.handleSliderClose
				}
			});
		}
		openDatasetCreation(id, type) {
			if (this.#isDatasetCreationOpening) {
				return;
			}
			this.#isDatasetCreationOpening = true;
			main_core.Runtime.loadExtension('biconnector.dataset-import-v2').then(exports => {
				exports.Slider.open(type, 0, {
					connectionId: id,
					connectionType: type
				});
			}).catch(() => {
				BX.UI.Notification.Center.notify({
					content: main_core.Text.encode(main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_OPEN_DATASET_CREATION_ERROR'))
				});
			}).finally(() => {
				this.#isDatasetCreationOpening = false;
			});
		}
		openCreateSourceSlider() {
			const sliderLink = new main_core.Uri('/bitrix/components/bitrix/biconnector.apachesuperset.source.connect.list/slider.php');
			BX.SidePanel.Instance.open(sliderLink.toString(), {
				width: 900,
				allowChangeHistory: false,
				cacheable: false
			});
		}
		changeActivitySource(id, moduleId) {
			main_core.ajax.runAction('biconnector.externalsource.source.changeActivity', {
				data: {
					id,
					moduleId
				}
			}).then(() => {
				this.getGrid().reload();
			}).catch(response => {
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_CHANGE_ACTIVITY_ERROR'));
			});
		}
		deleteSource(id, moduleId) {
			// The server keys a source row by its id and its module: the sources of BI and CRM are numbered apart.
			const opener = this.#grid.getRows().getById(`${main_core.Text.toInteger(id)}.${moduleId}`)?.getActionsButton() ?? null;
			main_core.ajax.runAction('biconnector.externalsource.source.validateBeforeDelete', {
				data: {
					id,
					moduleId
				}
			}).then(() => {
				this.#showDeleteSourcePopup(id, moduleId, opener);
			}).catch(response => {
				if (response.errors?.some(({
					code
				}) => code === 409)) {
					const tableCount = response.errors.find(({
						code
					}) => code === 409)?.customData?.tableCount ?? 0;
					this.#getDeleteSourceWithDatasetDialog(id, tableCount, opener).show();
					return;
				}
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_ERROR'));
			});
		}
		#showDeleteSourcePopup(id, moduleId, opener = null) {
			const confirmButton = new ui_buttons.Button({
				color: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_CAPTION_YES'),
				onclick: button => {
					button.setWaiting();
					main_core.ajax.runAction('biconnector.externalsource.source.delete', {
						data: {
							id,
							moduleId
						}
					}).then(() => {
						this.#focusKeeper.snapshot();
						this.getGrid().reload();
						messageBox.hide();
					}).catch(response => {
						messageBox.hide();
						this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_ERROR'));
					});
				}
			});
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_CAPTION_NO'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				onclick: () => messageBox.hide()
			});
			const contentNode = this.#getDeleteSourcePopupContent();
			const messageBox = new ui_system_dialog.Dialog({
				content: contentNode,
				centerButtons: [confirmButton, cancelButton],
				hasOverlay: true
			});
			biconnector_focusKeeper.bindDialogFocus(messageBox, this.#focusKeeper, {
				getNode: () => confirmButton.getContainer(),
				opener
			});
			// The window has no title: its question in the content is its name. The deletion cannot be undone,
			// so the window starts on the safe answer.
			this.#bindDialogA11y(messageBox, contentNode, () => cancelButton.getContainer(), {
				labelNode: () => contentNode
			});
			messageBox.show();
		}

		/**
		 * The keeper of the focus binds the window first and returns the focus itself: the window names itself,
		 * keeps Tab inside and fits a narrow screen.
		 */
		#bindDialogA11y(dialog, contentNode, initialFocus, options = {}) {
			return biconnector_dialogA11y.DialogA11y.bind(dialog, contentNode, {
				...options,
				initialFocus,
				restoreTarget: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
				narrow: true
			});
		}
		#getDeleteSourcePopupContent() {
			return main_core.Tag.render`
			<div class="biconnector-delete-source-popup-content">
				${main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_DELETE_POPUP_TITLE')}
			</div>
		`;
		}
		#getDeleteSourceWithDatasetDialog(id, tableCount, opener = null) {
			// The datasets open in a slider of their own, which takes the focus: the list does not pull it back.
			let isLeaving = false;
			let dialogA11y = null;
			const confirmButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_OK_CAPTION_MSGVER_1'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				onclick: () => {
					isLeaving = true;
					dialogA11y?.skipRestore();
					deleteSourcePopupInstance.hide();
					this.#openDatasetSlider(id);
				}
			});
			const contentNode = this.#getDeleteSourceWithDatasetDialogContent(tableCount);
			const deleteSourcePopupInstance = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_TITLE_MSGVER_1'),
				content: contentNode,
				centerButtons: [confirmButton, new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_CANCEL_CAPTION'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => deleteSourcePopupInstance.hide()
				})],
				hasOverlay: true,
				width: 446
			});
			biconnector_focusKeeper.bindDialogFocus(deleteSourcePopupInstance, this.#focusKeeper, {
				getNode: () => confirmButton.getContainer(),
				opener,
				shouldRestore: () => !isLeaving
			});
			dialogA11y = this.#bindDialogA11y(deleteSourcePopupInstance, contentNode, () => confirmButton.getContainer());
			return deleteSourcePopupInstance;
		}
		#getDeleteSourceWithDatasetDialogContent(tableCount) {
			const countText = tableCount > 0 ? main_core.Loc.getMessagePlural('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_TABLE_COUNT', tableCount, {
				'#COUNT#': tableCount
			}) : '';
			const text = [countText, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_WITH_DATASET_DELETE_DIALOG_DESCRIPTION_MSGVER_1')].filter(Boolean).join(' ');
			return main_core.Tag.render`
			<div class="biconnector-delete-source-with-dataset-dialog-content">${main_core.Text.encode(text)}</div>
		`;
		}
		#openDatasetSlider(id) {
			BX.SidePanel.Instance.open(this.#datasetUrl, {
				allowChangeHistory: false,
				cacheable: false,
				events: {
					onOpenComplete: event => {
						const slider = event.getSlider ? event.getSlider() : BX.SidePanel.Instance.getTopSlider();
						if (!slider) {
							return;
						}
						const sliderWindow = slider.getWindow();
						const tryApplyFilter = () => {
							if (sliderWindow && sliderWindow.BX && sliderWindow.BX.Main && sliderWindow.BX.Main.filterManager) {
								const filter = sliderWindow.BX.Main.filterManager.getById('biconnector_superset_external_dataset_grid');
								if (filter && filter instanceof sliderWindow.BX.Main.Filter) {
									const filterApi = filter.getApi();
									filterApi.setFields({
										'SOURCE.ID': String(id),
										'SOURCE.ID_label': this.#sourceTitleList[id]
									});
									filterApi.apply();
									return;
								}
							}
							setTimeout(tryApplyFilter, 100);
						};
						tryApplyFilter();
					}
				}
			});
		}
		#notifyError(response, fallbackMessage) {
			BX.UI.Notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, fallbackMessage)
			});
		}
	}
	main_core.Reflection.namespace('BX.BIConnector').ExternalSourceManager = ExternalSourceManager;

})(BX.BIConnector, BX.BIConnector.Grid, BX, BX.UI, BX.UI.System, BX.Event, BX.BIConnector, BX.BIConnector);
//# sourceMappingURL=script.js.map
