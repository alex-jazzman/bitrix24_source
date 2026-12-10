/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, ui_entitySelector) {
	'use strict';

	class ViewSelector {
		constructor(params) {
			this.groupId = params.groupId;
			this.taskId = params.taskId;
			this.epic = params.epic;
			this.canEdit = params.canEdit;
			this.dialog = null;
			this.node = null;
			this.nameNode = null;
			this.selectorNode = null;
			main_core_events.EventEmitter.subscribe('onChangeProjectLink', this.onChangeTaskProject.bind(this));
		}
		renderTo(container) {
			main_core.Dom.append(this.render(), container);
		}
		render() {
			this.node = main_core.Tag.render`
			<div>
				${this.renderName()}
				${this.canEdit ? this.renderSelector() : ''}
			</div>
		`;
			return this.node;
		}
		onChangeTaskProject(baseEvent) {
			const [groupId, taskId] = baseEvent.getCompatData();
			this.groupId = parseInt(groupId, 10);
			this.taskId = parseInt(taskId, 10);
			this.epic = null;
			this.dialog = null;
			this.updateSelector(null);
		}
		renderName() {
			if (main_core.Type.isNull(this.epic)) {
				return '';
			}
			const colorBorder = this.convertHexToRGBA(this.epic.color, 0.7);
			const colorBackground = this.convertHexToRGBA(this.epic.color, 0.3);
			this.nameNode = main_core.Tag.render`
			<div
				class="tasks-scrum__epic-selector--epic"
				style="background: ${colorBackground}; border-color: ${colorBorder};"
			>
				${main_core.Text.encode(this.epic.name)}
			</div>
		`;
			return this.nameNode;
		}
		renderSelector() {
			this.selectorNode = main_core.Tag.render`
			<div>
				<div class="ui-btn-link tasks-scrum__epic-selector--link">
					${this.getButtonText()}
				</div>
			</div>
		`;
			const buttonNode = this.selectorNode.firstElementChild;
			main_core.Event.bind(buttonNode, 'click', this.onClick.bind(this, buttonNode));
			return this.selectorNode;
		}
		onClick(buttonNode) {
			if (this.dialog) {
				if (this.dialog.isOpen()) {
					this.dialog.hide();
				} else {
					this.dialog.show();
				}
				return;
			}
			const preselectedItems = [];
			if (!main_core.Type.isNull(this.epic)) {
				preselectedItems.push(['epic-selector', this.epic.id]);
			}
			this.dialog = new ui_entitySelector.Dialog({
				id: main_core.Text.getRandom(),
				targetNode: this.selectorNode,
				width: 350,
				height: 300,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				compactView: true,
				hideOnDeselect: true,
				context: 'epic-selector-' + this.groupId,
				preselectedItems: preselectedItems,
				entities: [{
					id: 'epic-selector',
					options: {
						groupId: this.groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}],
				searchOptions: {
					allowCreateItem: true,
					footerOptions: {
						label: main_core.Loc.getMessage('TSE_SELECTOR_SEARCHER_EPIC_ADD')
					}
				},
				events: {
					'Search:onItemCreateAsync': event => {
						return new Promise(resolve => {
							const {
								searchQuery
							} = event.getData();
							this.createEpic(searchQuery.getQuery()).then(epic => {
								const epicDialogItem = this.getEpicDialogItem(epic);
								epicDialogItem.selected = true;
								epicDialogItem.sort = 1;
								this.dialog.addItem(epicDialogItem);
								this.dialog.hide();
								resolve();
							});
						});
					}
				},
				tagSelectorOptions: {
					textBoxWidth: 300
				}
			});
			this.dialog.subscribe('onHide', () => {
				const selectedItems = this.dialog.getSelectedItems();
				const epicId = selectedItems.length ? selectedItems[0].getId() : 0;
				this.changeTaskEpic(epicId).then(epic => this.updateSelector(epic));
			});
			this.dialog.show();
		}
		updateSelector(epic) {
			this.epic = epic;
			if (this.canEdit) {
				this.selectorNode.firstElementChild.textContent = this.getButtonText();
			}
			if (main_core.Type.isNull(epic)) {
				main_core.Dom.remove(this.nameNode);
				this.nameNode = null;
			} else {
				if (main_core.Type.isNull(this.nameNode)) {
					main_core.Dom.insertBefore(this.renderName(), this.selectorNode);
				} else {
					main_core.Dom.replace(this.nameNode, this.renderName());
				}
			}
		}
		getEpicDialogItem(epic) {
			return {
				id: epic.id,
				entityId: 'epic-selector',
				title: epic.name,
				tabs: 'recents',
				avatarOptions: {
					bgColor: epic.color,
					bgImage: 'none'
				}
			};
		}
		changeTaskEpic(epicId) {
			return main_core.ajax.runComponentAction('bitrix:tasks.scrum.epic.selector', 'changeTaskEpic', {
				mode: 'class',
				data: {
					taskId: this.taskId,
					epicId: epicId
				}
			}).then(response => {
				return response.data;
			}).catch(response => this.showErrorAlert(response));
		}
		createEpic(epicName) {
			return main_core.ajax.runAction('bitrix:tasks.scrum.epic.createEpic', {
				data: {
					groupId: this.groupId,
					name: epicName
				}
			}).then(response => {
				return response.data;
			}).catch(response => this.showErrorAlert(response));
		}
		getButtonText() {
			if (main_core.Type.isNull(this.epic)) {
				return main_core.Loc.getMessage('TSE_SELECTOR_ADD');
			} else {
				return main_core.Loc.getMessage('TSE_SELECTOR_EDIT');
			}
		}
		convertHexToRGBA(hexCode, opacity) {
			let hex = hexCode.replace('#', '');
			if (hex.length === 3) {
				hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
			}
			const r = parseInt(hex.substring(0, 2), 16);
			const g = parseInt(hex.substring(2, 4), 16);
			const b = parseInt(hex.substring(4, 6), 16);
			return `rgba(${r},${g},${b},${opacity})`;
		}
		showErrorAlert(response, alertTitle) {
			if (main_core.Type.isUndefined(response.errors)) {
				return;
			}
			if (response.errors.length) {
				const firstError = response.errors.shift();
				if (firstError) {
					const errorCode = firstError.code ? firstError.code : '';
					const message = firstError.message + ' ' + errorCode;
					const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TSE_SELECTOR_ERROR_POPUP_TITLE');
					top.BX.UI.Dialogs.MessageBox.alert(message, title);
				}
			}
		}
	}

	class EditSelector {
		constructor(params) {
			this.groupId = params.groupId;
			this.taskId = params.taskId;
			this.savedEpic = params.epic;
			this.inputName = params.inputName;
			this.selector = null;
			this.node = null;
			this.inputNode = null;
			main_core_events.EventEmitter.subscribe('BX.Tasks.MemberSelector:projectSelected', this.onProjectSelected.bind(this));
			main_core_events.EventEmitter.subscribe('BX.Tasks.Component.Task:projectPreselected', this.onProjectPreselected.bind(this));
		}
		renderTo(container) {
			this.node = container;
			main_core.Dom.addClass(this.node, 'tasks-scrum-epic-edit-selector');
			if (this.inputName) {
				main_core.Dom.append(this.renderInput(), this.node);
			}
			this.buildSelector().renderTo(this.node);
		}
		renderInput() {
			const value = this.savedEpic ? parseInt(this.savedEpic.id, 10) : 0;
			this.inputNode = main_core.Tag.render`
			<input type="hidden" name="${main_core.Text.encode(this.inputName)}" value="${value}">
		`;
			return this.inputNode;
		}
		buildSelector() {
			const preselectedItems = [];
			if (this.savedEpic) {
				preselectedItems.push(['epic-selector', this.savedEpic.id]);
				this.updateInputValue(this.savedEpic.id);
			}
			this.selector = new ui_entitySelector.TagSelector({
				multiple: false,
				textBoxWidth: 200,
				dialogOptions: {
					width: 350,
					height: 240,
					dropdownMode: true,
					compactView: true,
					multiple: false,
					hideOnDeselect: true,
					context: 'epic-selector-' + this.groupId,
					preselectedItems: preselectedItems,
					entities: [{
						id: 'epic-selector',
						options: {
							groupId: this.groupId
						},
						dynamicLoad: true,
						dynamicSearch: true
					}],
					searchOptions: {
						allowCreateItem: true,
						footerOptions: {
							label: main_core.Loc.getMessage('TSE_SELECTOR_SEARCHER_EPIC_ADD')
						}
					},
					items: [],
					events: {
						'Search:onItemCreateAsync': event => {
							return new Promise(resolve => {
								const {
									searchQuery
								} = event.getData();
								const dialog = event.getTarget();
								this.createEpic(searchQuery.getQuery()).then(epic => {
									const epicDialogItem = this.getEpicDialogItem(epic);
									epicDialogItem.selected = true;
									epicDialogItem.sort = 1;
									dialog.addItem(epicDialogItem);
									this.updateInputValue(epicDialogItem.id);
									resolve();
								});
							});
						},
						'Item:onSelect': event => {
							const selectedItem = event.getData().item;
							this.updateInputValue(selectedItem.getId());
						},
						'Item:onDeselect': event => {
							const dialog = event.getTarget();
							setTimeout(() => {
								if (dialog.getSelectedItems().length === 0) {
									this.updateInputValue(0);
								}
							}, 50);
						}
					}
				}
			});
			this.selector.subscribe('onMetaEnter', baseEvent => {
				const tagSelector = baseEvent.getTarget();
				if (tagSelector.getDialog().isOpen()) {
					const {
						event: keyboardEvent
					} = baseEvent.getData();
					keyboardEvent.stopPropagation();
				}
			});
			return this.selector;
		}
		onProjectSelected(baseEvent) {
			const data = baseEvent.getData();
			this.groupId = parseInt(data.ID, 10);
			this.updateInputValue(0);
			this.savedEpic = null;
			main_core.Dom.clean(this.node);
			this.renderTo(this.node);
		}
		onProjectPreselected(baseEvent) {
			const data = baseEvent.getData();
			this.groupId = parseInt(data.groupId, 10);
			main_core.Dom.clean(this.node);
			this.renderTo(this.node);
		}
		updateInputValue(epicId) {
			this.inputNode.value = parseInt(epicId, 10);
		}
		getEpicDialogItem(epic) {
			return {
				id: epic.id,
				entityId: 'epic-selector',
				title: epic.name,
				tabs: 'recents',
				avatarOptions: {
					bgColor: epic.color,
					bgImage: 'none'
				}
			};
		}
		createEpic(epicName) {
			return main_core.ajax.runAction('bitrix:tasks.scrum.epic.createEpic', {
				data: {
					groupId: this.groupId,
					name: epicName
				}
			}).then(response => {
				return response.data;
			}).catch(response => this.showErrorAlert(response));
		}
		showErrorAlert(response, alertTitle) {
			if (main_core.Type.isUndefined(response.errors)) {
				return;
			}
			if (response.errors.length) {
				const firstError = response.errors.shift();
				if (firstError) {
					const errorCode = firstError.code ? firstError.code : '';
					const message = firstError.message + ' ' + errorCode;
					const title = alertTitle ? alertTitle : main_core.Loc.getMessage('TSE_SELECTOR_ERROR_POPUP_TITLE');
					top.BX.UI.Dialogs.MessageBox.alert(message, title);
				}
			}
		}
	}

	class EpicSelector {
		constructor(params) {
			this.groupId = parseInt(params.groupId, 10);
			this.taskId = parseInt(params.taskId, 10);
			this.epic = main_core.Type.isPlainObject(params.epic) ? params.epic : null;
			this.canEdit = params.canEdit === 'Y';
			this.mode = params.mode === 'edit' ? 'edit' : 'view';
			this.inputName = params.inputName;
		}
		renderTo(container) {
			if (this.mode === 'edit' && this.canEdit) {
				new EditSelector({
					groupId: this.groupId,
					taskId: this.taskId,
					epic: this.epic,
					inputName: this.inputName
				}).renderTo(container);
			} else {
				new ViewSelector({
					groupId: this.groupId,
					taskId: this.taskId,
					epic: this.epic,
					canEdit: this.canEdit
				}).renderTo(container);
			}
		}
	}

	exports.EpicSelector = EpicSelector;

})(this.BX.Tasks.Scrum = this.BX.Tasks.Scrum || {}, BX, BX.Event, BX.UI.EntitySelector);
//# sourceMappingURL=script.js.map
