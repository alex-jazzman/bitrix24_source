/* eslint-disable */
(function (biconnector_errorMessage, biconnector_fileExport, biconnector_loadingPopup, main_popup, main_core, main_core_events, ui_buttons, ui_system_dialog, biconnector_focusKeeper, biconnector_dialogA11y, ui_a11y) {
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

	const NEW_GROUP_ID = 'new_T0';
	/** The suffix the server keys the rows of groups with: groups and tables are numbered apart. */
	const GROUP_ROW_SUFFIX = '_G';
	const TABLE_GROUP_POPUP_ID = 'biconnector-table-group';
	/** The field the filter of the section keeps its level in; the reports grid names it the same way. */
	const GROUP_FILTER_FIELD = 'GROUPS.ID';

	/** A window of a group that opens quicker than this is not announced as loading: its own focus tells enough. */
	const GROUP_POPUP_LOADING_ANNOUNCE_DELAY_MS = 300;
	const CREATE_MENU_ID = 'biconnector-dataset-creation-menu';
	const CREATE_MENU_ITEM_NEW_GROUP = 'new-group';
	/** What the items of the import open the slider with; the server names the items, the page acts. */
	const CREATE_MENU_IMPORT_SOURCES = {
		'import-csv': 'csv',
		'external-connection': '1c'
	};

	/**
	 * @namespace BX.BIConnector
	 */
	class ExternalDatasetManager {
		#grid;
		#filter;
		#isAvailableGroupManagement = false;
		#createMenuItems = [];
		#isGroupLevelOnRender = false;
		#isGroupPopupOpening = false;
		#focusKeeper;
		constructor(props) {
			this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
			this.#filter = BX.Main.filterManager.getById(props.gridId);
			this.#focusKeeper = new biconnector_focusKeeper.FocusKeeper({
				grid: this.#grid,
				getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null
			});
			this.#focusKeeper.attach();
			// A table opens from the menu of its row by a handler of the server, past this list.
			this.#focusKeeper.watchRowMenuSliders();
			this.#isAvailableGroupManagement = props.isAvailableGroupManagement === true;
			this.#createMenuItems = Array.isArray(props.createMenuItems) ? props.createMenuItems : [];
			this.#isGroupLevelOnRender = props.isGroupLevelSelected === true;
			this.#subscribeToEvents();
			this.#initHints();
		}

		/**
		 * The level of the section is a condition of the filter and nothing else: the grid asks the
		 * server on its own, the slider is not reloaded, and the way back up is taking the condition off.
		 */
		handleGroupTitleClick(groupJson) {
			this.handleDatasetFilterChange({
				fieldId: GROUP_FILTER_FIELD,
				...groupJson
			});
		}

		/**
		 * The menu of the create button of the panel.
		 *
		 * The menu is built anew at every opening and is never cached: the level of the section changes
		 * on the page itself - a group is entered by a click on its row, and the filter is applied
		 * without a reload - so the answer to "may a group be created right now" holds only for the
		 * moment it is asked.
		 */
		showCreationMenu(event) {
			const openedMenu = main_popup.MenuManager.getMenuById(CREATE_MENU_ID);
			if (openedMenu) {
				openedMenu.close();
				return;
			}
			const menuPart = event.target;
			const menu = main_popup.MenuManager.create({
				id: CREATE_MENU_ID,
				bindElement: menuPart,
				cacheable: false,
				closeByEsc: true,
				// Set explicitly: by default main.popup traps the focus only where ui.a11y enables it, and without
				// the trap the keyboard does not enter the menu and the arrows do not move in it.
				focusTrap: {
					initialFocus: 'container'
				},
				// While a popup fades in, main.popup keeps its trap idle, so a key pressed in that moment is lost.
				// The fading is set back before the show for the mouse only.
				animation: false,
				closeIcon: false,
				autoHide: true,
				angle: true,
				offsetLeft: 20,
				items: this.#createMenuItems.map(item => ({
					text: item.text,
					// A group inside a group does not exist, so on the level of a group the item is drawn
					// unavailable instead of being taken away.
					disabled: item.id === CREATE_MENU_ITEM_NEW_GROUP && this.#isGroupLevelSelected(),
					onclick: (clickEvent, menuItem) => {
						// A disabled item of main.popup is only drawn so: the click still reaches the handler.
						if (menuItem.isDisabled()) {
							return;
						}
						if (item.id === CREATE_MENU_ITEM_NEW_GROUP) {
							// The window of the group brings the focus back to the menu part of the Create button.
							this.#focusKeeper.setTarget({
								element: menuPart
							});
						}
						menu.close();
						this.#runCreateMenuAction(item.id);
					}
				}))
			});
			const menuPartNode = event.currentTarget ?? event.target.closest('.ui-btn-menu');
			const popup = menu.getPopupWindow();
			popup.subscribe('onShow', () => {
				main_core.Dom.attr(menuPartNode, 'aria-expanded', 'true');
			});
			popup.subscribe('onClose', () => {
				main_core.Dom.attr(menuPartNode, 'aria-expanded', 'false');
			});
			const isKeyboard = ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'keyboard';
			popup.setAnimation(isKeyboard ? false : 'fading');
			menu.show();
		}
		#runCreateMenuAction(itemId) {
			if (itemId === CREATE_MENU_ITEM_NEW_GROUP) {
				this.showCreationGroupPopup();
				return;
			}
			const source = CREATE_MENU_IMPORT_SOURCES[itemId];
			if (source) {
				BX.BIConnector.DatasetImportV2.Slider.open(source);
			}
		}

		/**
		 * Tells whether the section stands on a group right now.
		 *
		 * The level lives in the filter, and the filter of the page is the only one who knows it after
		 * the very first drawing. The answer of the server is kept for the moment the filter is not up
		 * yet, so that the item does not blink on the loading of the page.
		 */
		#isGroupLevelSelected() {
			const filterFieldsValues = this.#filter?.getFilterFieldsValues();
			if (!filterFieldsValues) {
				return this.#isGroupLevelOnRender;
			}
			const selectedGroups = filterFieldsValues[GROUP_FILTER_FIELD] ?? [];
			return selectedGroups.length > 0;
		}
		showCreationGroupPopup() {
			if (this.#isGroupLevelSelected()) {
				return;
			}
			this.#openGroupPopup(NEW_GROUP_ID);
		}
		editGroup(groupId) {
			this.#setGroupRowTarget(groupId);
			this.#openGroupPopup(`T${main_core.Text.toInteger(groupId)}`);
		}
		deleteGroup(groupId) {
			this.#setGroupRowTarget(groupId);

			// The deletion cannot be undone, so the dialog opens with the focus on the safe answer.
			const cancelButton = new ui_buttons.CancelButton({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				dataset: {
					autofocus: ''
				},
				onclick: () => dialog.hide()
			});

			// The dialog repeats the one the reports grid asks a group deletion with: the destructive
			// answer is the accented one, the way out is plain.
			const contentNode = main_core.Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${main_core.Text.encode(main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_MESSAGE'))}
			</div>
		`;
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_TITLE'),
				content: contentNode,
				hasCloseButton: true,
				closeByEsc: true,
				hasOverlay: true,
				disableScrolling: true,
				centerButtons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_CONFIRM'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED_ALERT,
					useAirDesign: true,
					onclick: button => {
						button.setWaiting();
						void this.#deleteGroupRequest(main_core.Text.toInteger(groupId)).finally(() => dialog.hide());
					}
				}), cancelButton]
			});
			biconnector_focusKeeper.bindDialogFocus(dialog, this.#focusKeeper, {
				initialFocus: () => cancelButton.getContainer()
			});
			this.#bindDialogA11y(dialog, contentNode, () => cancelButton.getContainer());
			dialog.show();
		}

		/**
		 * The keeper of the focus binds the window first and returns the focus itself: the window only names
		 * itself after its title, keeps Tab inside and fits a narrow screen.
		 */
		#bindDialogA11y(dialog, contentNode, initialFocus) {
			return biconnector_dialogA11y.DialogA11y.bind(dialog, contentNode, {
				initialFocus,
				restoreTarget: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
				narrow: true
			});
		}
		#setGroupRowTarget(groupId) {
			const id = main_core.Text.toInteger(groupId);
			this.#focusKeeper.setTarget({
				rowId: `${id}${GROUP_ROW_SUFFIX}`,
				groupId: String(id),
				role: biconnector_focusKeeper.ROLE_ACTIONS
			});
		}
		#getRowActionsButton(rowId) {
			return this.#grid.getRows().getById(rowId)?.getActionsButton() ?? null;
		}
		#restoreFocusAfterGroupPopup(popup = null) {
			const groupPopup = popup ?? main_popup.PopupManager.getPopupById(TABLE_GROUP_POPUP_ID);
			this.#focusKeeper.restore('dialog', groupPopup?.getPopupContainer() ?? null);
		}
		#openGroupPopup(groupIdCode) {
			if (!this.#isAvailableGroupManagement) {
				return;
			}
			if (this.#isGroupPopupOpening) {
				return;
			}
			this.#isGroupPopupOpening = true;
			// The window takes seconds to load while the focus stays on what opened it: the keyboard is told it is coming.
			const loadingAnnounceTimer = setTimeout(() => {
				const loading = main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_LOADING_ARIA') ?? '';
				ui_a11y.LiveAnnouncer.announce(loading);
			}, GROUP_POPUP_LOADING_ANNOUNCE_DELAY_MS);

			// The editor pulls in the entity selector and Vue, so it is loaded only when it is opened.
			Promise.all([main_core.Runtime.loadExtension('biconnector.table-group'), main_core.ajax.runAction('biconnector.TableGroup.loadSettingsData', {})]).then(([{
				TableGroupPopup
			}, response]) => {
				TableGroupPopup.open({
					groupId: groupIdCode,
					groups: response.data.groups ?? [],
					tables: response.data.tables ?? [],
					saveEnabled: true
				});
			}).catch(response => {
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_SAVE_ERROR'));
			}).finally(() => {
				clearTimeout(loadingAnnounceTimer);
				this.#isGroupPopupOpening = false;
			});
		}

		// The chain of the action is a BX.Promise, and that one has no finally(): awaiting it here gives
		// back a native promise the caller closes its dialog by, whatever the answer of the server was.
		async #deleteGroupRequest(groupId) {
			try {
				await main_core.ajax.runAction('biconnector.TableGroup.delete', {
					data: {
						groupId
					}
				});
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			} catch (response) {
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_SAVE_ERROR'));
			}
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
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', event => {
				const [messageEvent] = event.getData();
				if (messageEvent.getEventId() === 'BIConnector.dataset-import:onDatasetCreated') {
					this.#focusKeeper.snapshot();
					this.#grid.reload();
					// The slider of the table closes after its save: the focus waits for it.
					this.#focusKeeper.restoreAfterSlider();
				}
			});
			main_core_events.EventEmitter.subscribe('Grid::updated', () => {
				this.#initHints();
			});

			// The popup of the rights slider writes by its own button here: the page opened it and only
			// redraws the list by the answer of that one save.
			main_core_events.EventEmitter.subscribe('BIConnector.TableGroupPopup:onGroupSaved', () => {
				this.#focusKeeper.snapshot();
				this.#grid.reload();
			});

			// The window of a group says it closes while its content is still in place; the global close is the fallback.
			main_core_events.EventEmitter.subscribe('BIConnector.TableGroupPopup:onPopupClose', () => {
				this.#restoreFocusAfterGroupPopup();
			});
			main_core_events.EventEmitter.subscribe('BX.Main.Popup:onAfterClose', event => {
				const [popup] = event.getCompatData();
				if (popup?.getId?.() === TABLE_GROUP_POPUP_ID) {
					this.#restoreFocusAfterGroupPopup(popup);
				}
			});
		}
		handleCreatedByClick(ownerData) {
			this.handleDatasetFilterChange({
				fieldId: 'CREATED_BY_ID',
				...ownerData
			});
		}
		handleUpdatedByClick(ownerData) {
			this.handleDatasetFilterChange({
				fieldId: 'UPDATED_BY_ID',
				...ownerData
			});
		}
		handleSourceClick(sourceData) {
			this.handleDatasetFilterChange({
				fieldId: 'SOURCE.ID',
				...sourceData
			});
		}
		handleDatasetFilterChange(fieldData) {
			const filterFieldsValues = this.#filter.getFilterFieldsValues();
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
			const filterApi = this.#filter.getApi();
			const filterToExtend = {};
			filterToExtend[fieldData.fieldId] = currentFilteredField;
			filterToExtend[`${fieldData.fieldId}_label`] = currentFilteredFieldLabel;
			this.#focusKeeper.snapshot('filter');
			filterApi.extendFilter(filterToExtend);
		}
		exportDataset(id) {
			this.#grid.tableFade();
			biconnector_fileExport.FileExport.getInstance().downloadOnce(id).then(() => {
				this.#grid.tableUnfade();
			}).catch(() => {
				this.#grid.tableUnfade();
			});
		}
		deleteDataset(datasetId, datasetType) {
			const actionsButton = this.#getRowActionsButton(String(main_core.Text.toInteger(datasetId)));
			if (actionsButton) {
				this.#focusKeeper.setTarget({
					element: actionsButton
				});
			}
			const callbacks = {
				loadData: () => this.#checkRelatedDatasets(datasetId),
				checkData: result => result.data && result.data.length > 0,
				onSuccess: ({
					opener
				} = {}) => {
					this.#getRelatedDatasetsWarningPopup(datasetId, datasetType, opener ?? actionsButton).show();
				},
				onFail: ({
					opener
				} = {}) => {
					this.#getDeleteDatasetPopup(datasetId, opener ?? actionsButton).show();
				}
			};
			const loadingPopupOptions = {
				callbacks
			};
			if (actionsButton) {
				loadingPopupOptions.opener = actionsButton;
			}
			const loadingPopup = new biconnector_loadingPopup.LoadingPopup(loadingPopupOptions);
			loadingPopup.showLoadPopup();
		}
		#getDeleteDatasetPopup(datasetId, opener = null) {
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					autofocus: ''
				},
				onclick: () => deleteDatasetPopupInstance.hide()
			});
			const contentNode = this.#getDeleteDatasetPopupContent();
			const deleteDatasetPopupInstance = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_TITLE_MSGVER_2'),
				content: contentNode,
				centerButtons: [cancelButton, new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_YES'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: button => {
						button.setWaiting();
						this.deleteDatasetAjaxAction(datasetId).then(() => {
							this.#focusKeeper.snapshot();
							this.#grid.reload();
							deleteDatasetPopupInstance.hide();
						}).catch(response => {
							deleteDatasetPopupInstance.hide();
							this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_ERROR'));
						});
					}
				})],
				hasOverlay: true,
				width: 400
			});
			biconnector_focusKeeper.bindDialogFocus(deleteDatasetPopupInstance, this.#focusKeeper, {
				initialFocus: () => cancelButton.getContainer(),
				opener
			});
			this.#bindDialogA11y(deleteDatasetPopupInstance, contentNode, () => cancelButton.getContainer());
			return deleteDatasetPopupInstance;
		}
		#getDeleteDatasetPopupContent() {
			return main_core.Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_DESCRIPTION_MSGVER_2')}
			</div>
		`;
		}
		deleteDatasetAjaxAction(datasetId) {
			return main_core.ajax.runAction('biconnector.externalsource.dataset.delete', {
				data: {
					id: datasetId
				}
			});
		}
		createExternalDataset(datasetId) {
			this.#grid.tableFade();
			main_core.ajax.runAction('biconnector.externalsource.dataset.getCreateUrl', {
				data: {
					id: datasetId
				}
			}).then(response => {
				const link = response.data;
				if (link) {
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			}).catch(response => {
				this.#grid.tableUnfade();
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1'));
			});
		}
		createExternalDatasetByName(tableName) {
			this.#grid.tableFade();
			main_core.ajax.runAction('biconnector.externalsource.dataset.getCreateUrlByName', {
				data: {
					tableName
				}
			}).then(response => {
				const link = response.data;
				if (link) {
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			}).catch(response => {
				this.#grid.tableUnfade();
				this.#notifyError(response, main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1'));
			});
		}
		showSupersetError() {
			BX.UI.Notification.Center.notify({
				content: main_core.Text.encode(main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1'))
			});
		}
		#notifyError(response, fallbackMessage) {
			BX.UI.Notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, fallbackMessage)
			});
		}
		#checkRelatedDatasets(datasetId) {
			return main_core.ajax.runAction('biconnector.externalsource.dataset.getRelatedSupersetDatasets', {
				data: {
					id: datasetId
				}
			});
		}
		#getRelatedDatasetsWarningPopup(datasetId, datasetType, opener = null) {
			const warningContent = this.#getWarningDatasetPopupContent();
			// The dataset opens in a slider of its own, which takes the focus: the list does not pull it back.
			let isLeaving = false;
			let dialogA11y = null;
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					autofocus: ''
				},
				onclick: () => popup.hide()
			});
			const popup = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_TITLE'),
				content: warningContent,
				centerButtons: [cancelButton, new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_GO_BUTTON'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => {
						isLeaving = true;
						dialogA11y?.skipRestore();
						BX.BIConnector.DatasetImportV2.Slider.open(datasetType, datasetId, {}, {
							properties: {
								isOpenInitially: false,
								isOpenOnLoadData: false
							},
							fields: {
								isOpenInitially: false,
								isOpenOnLoadData: false
							}
						});
						popup.hide();
					}
				})],
				hasOverlay: true,
				width: 400
			});
			biconnector_focusKeeper.bindDialogFocus(popup, this.#focusKeeper, {
				initialFocus: () => cancelButton.getContainer(),
				opener,
				shouldRestore: () => !isLeaving
			});
			dialogA11y = this.#bindDialogA11y(popup, warningContent, () => cancelButton.getContainer());
			return popup;
		}
		#getWarningDatasetPopupContent() {
			return main_core.Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${main_core.Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_TEXT')}
			</div>
		`;
		}
	}
	main_core.Reflection.namespace('BX.BIConnector').ExternalDatasetManager = ExternalDatasetManager;

})(BX.BIConnector, BX.BIConnector.FileExport, BX.BIConnector, BX.Main, BX, BX.Event, BX.UI, BX.UI.System, BX.BIConnector, BX.BIConnector, BX.UI.Accessibility);
//# sourceMappingURL=script.js.map
