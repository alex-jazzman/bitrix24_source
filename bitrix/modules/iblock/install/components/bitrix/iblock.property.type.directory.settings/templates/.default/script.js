/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_alerts, main_core_events, main_popup, ui_vue3) {
	'use strict';

	class GridController {
		constructor(options) {
			this.grid = BX.Main.gridManager.getInstanceById(options.gridId);
			this.initGrid();
		}
		getGridBodyRows() {
			return this.grid.getRows().getBodyChild();
		}
		initGrid() {
			main_core_events.EventEmitter.subscribe('Grid::updated', event => {
				const grid = event.getCompatData()[0];
				if (grid && grid.getId() === this.grid.getId()) {
					const delayToExitStream = 10;
					setTimeout(this.initGridRows.bind(this), delayToExitStream);
				}
			});
			this.initGridRows();
		}
		initGridRows() {
			const bodyRows = this.getGridBodyRows();
			if (bodyRows.length === 0) {
				for (let i = 0; i < 5; i++) {
					this.prependRowEditor();
				}
			} else {
				bodyRows.forEach(row => {
					row.edit();
				});
			}
		}
		prependRowEditor() {
			const newRow = this.grid.prependRowEditor();
			newRow.setId('');
			newRow.unselect();
		}
		removeGridSelectedRows() {
			const rows = this.grid.getRows().getSelected(false);
			if (main_core.Type.isArray(rows)) {
				rows.forEach(row => {
					row.hide();
				});
				this.grid.getRows().reset();
			}
		}
	}

	class SettingsForm {
		newDirectoryValue = '-1';
		static createApp(gridController, options) {
			const form = new SettingsForm(gridController, options);
			form.app = ui_vue3.BitrixVue.createApp(form.getAppConfig()).mount(options.settingsFormSelector);
			return form;
		}
		constructor(gridController, options) {
			this.gridController = gridController;
			this.directoryItems = main_core.Type.isArray(options.directoryItems) ? options.directoryItems : [];
			this.selectedDirectory = this.newDirectoryValue;
			if (options.selectedDirectory) {
				const selectedItem = this.directoryItems.find(item => item.VALUE === options.selectedDirectory);
				if (selectedItem) {
					this.selectedDirectory = selectedItem.VALUE;
				}
			}
		}
		reloadDirectory(directoryTableName) {
			const url = new main_core.Uri(location.href);
			url.setQueryParam('directoryTableName', directoryTableName);
			location.href = url.toString();
		}
		getDirectoryName() {
			return this.app.directoryName || '';
		}
		getDirectoryValue() {
			return this.app.directoryValue || '';
		}
		getAppConfig() {
			const form = this;
			return function () {
				return {
					data() {
						return {
							directoryName: null,
							directoryValue: form.selectedDirectory,
							directoryItems: form.directoryItems
						};
					},
					computed: {
						selectedDirectoryName() {
							if (this.isNewDirectory) {
								return main_core.Loc.getMessage('IBLOCK_PROPERTY_TYPE_DIRECTORY_SETTINGS_NEW_DIRECTORY_NAME');
							}
							return this.directoryItemsMap[this.directoryValue];
						},
						directoryItemsMap() {
							const result = {};
							this.directoryItems.forEach(item => {
								result[item.VALUE] = item.NAME;
							});
							return result;
						},
						directoryItemsFull() {
							const result = [{
								NAME: main_core.Loc.getMessage('IBLOCK_PROPERTY_TYPE_DIRECTORY_SETTINGS_NEW_DIRECTORY_NAME'),
								VALUE: form.newDirectoryValue
							}];
							result.push(...this.directoryItems);
							return result;
						},
						directoryItemsAsMenuItems() {
							return this.directoryItemsFull.map(item => {
								return {
									id: item.VALUE,
									text: item.NAME,
									onclick: this.onSelectDirectoryItem.bind(this)
								};
							});
						},
						isNewDirectory() {
							return this.directoryValue === form.newDirectoryValue;
						}
					},
					methods: {
						getDirectoryDropdownMenu(bindElement) {
							const menuId = 'directory-items';
							let menu = main_popup.MenuManager.getMenuById(menuId);

							// destroy menu if binded element destroyed
							if (menu && bindElement && menu.getPopupWindow().bindElement !== bindElement) {
								main_popup.MenuManager.destroy(menu.getId());
								menu = null;
							}
							if (!menu && bindElement) {
								menu = main_popup.MenuManager.create({
									id: menuId,
									items: this.directoryItemsAsMenuItems,
									bindElement
								});
							}
							return menu;
						},
						toggleDirectoryDropdown(e) {
							this.getDirectoryDropdownMenu(e.target).toggle();
						},
						onSelectDirectoryItem(e, item) {
							this.directoryValue = item.id;
							this.getDirectoryDropdownMenu().close();
							form.reloadDirectory(this.directoryValue);
						},
						addNewRow() {
							form.gridController.prependRowEditor();
						}
					}
				};
			}();
		}
	}

	class PropertyDirectorySettings {
		constructor(options) {
			this.gridController = new GridController(options);
			this.signedParameters = options.signedParameters;
			this.settingsForm = SettingsForm.createApp(this.gridController, options);
			this.initErrorAlert();
			this.initSaveButton();
		}
		removeGridSelectedRows() {
			this.gridController.removeGridSelectedRows();
		}
		initSaveButton() {
			const button = document.querySelector('#ui-button-panel-save');
			if (button) {
				button.addEventListener('click', async e => {
					e.preventDefault();
					await this.clearErrors();
					main_core.ajax.runComponentAction('bitrix:iblock.property.type.directory.settings', 'save', {
						data: this.getFormData(),
						mode: 'class',
						signedParameters: this.signedParameters
					}).then(response => {
						button.classList.remove('ui-btn-wait');
						location.reload();
					}).catch(response => {
						button.classList.remove('ui-btn-wait');
						this.showErrors(response.errors);
					});
				});
			}
		}
		clearErrors() {
			return new Promise((resolve, reject) => {
				const animateClosingDelay = 300;
				this.errorAlert.hide();
				setTimeout(resolve, animateClosingDelay);
			});
		}
		showErrors(errors) {
			this.errorAlert.setText(errors.map(i => i.message).join('<br>'));
			this.errorAlert.renderTo(document.querySelector('#ui-button-panel'));
		}
		initErrorAlert() {
			this.errorAlert = new ui_alerts.Alert({
				color: ui_alerts.AlertColor.DANGER,
				animated: true,
				customClass: 'iblock-property-type-directory-settings-errors-container'
			});
		}
		getFormData() {
			const result = new FormData();
			result.append('fields[DIRECTORY_NAME]', this.settingsForm.getDirectoryName());
			result.append('fields[DIRECTORY_TABLE_NAME]', this.settingsForm.getDirectoryValue());
			let newRowsCount = 0;
			this.gridController.getGridBodyRows().forEach(row => {
				let id = parseInt(row.getId());
				if (isNaN(id) || !id) {
					newRowsCount++;
					id = 'n' + newRowsCount;
				}
				const rowValues = row.getEditorValue();
				if (row.isShown() === false) {
					rowValues.UF_DELETE = 'Y';
				}
				for (const fieldName in rowValues) {
					if (Object.hasOwnProperty.call(rowValues, fieldName)) {
						result.append(`fields[DIRECTORY_ITEMS][${id}][${fieldName}]`, rowValues[fieldName]);
					}
				}
			});
			return result;
		}
	}

	exports.PropertyDirectorySettings = PropertyDirectorySettings;

})(this.BX.Iblock = this.BX.Iblock || {}, BX, BX.UI, BX.Event, BX.Main, BX.Vue3);
//# sourceMappingURL=script.js.map
