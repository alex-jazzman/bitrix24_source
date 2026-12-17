(function() {

	'use strict';

	BX.namespace('BX.Tasks.Kanban');

	const POPUP_DATASET = {
		element: 'kanban-element',
		testid: 'tasks-kanban-bulk-actions',
	};
	const PANEL_HEIGHT = 58;
	const TASKS_REFRESH_CHUNK_SIZE = 50;
	const SUBMENU_OPTIONS = '{"maxWidth":360}';
	const STAGE_SELECTION_ACTION_IDS = new Set(['setstage']);
	let operationCounter = 0;

	const CRM_ENTITY_PREFIXES = {
		deal: 'D',
		contact: 'C',
		company: 'CO',
		lead: 'L',
		smart_invoice: 'SI',
	};

	BX.Tasks.Kanban.BulkActions = function(grid, options = {})
	{
		this.grid = grid;
		this.renderPanel = options.renderPanel !== false;
		this.panel = null;
		this.parameterPopup = null;
		this.selectorDialog = null;
		this.calendar = null;
		this.selectionLocked = false;
		this.activeOperation = null;
		this.hasStageSelectionCommand = false;
		this.popupRevision = 0;
		this.isDestroyed = false;
		this.stageDeletionDialog = null;
		this.stageDeletionDialogPromise = null;
		this.stageDeletionOperation = null;

		if (this.renderPanel)
		{
			this.init();
		}
	};

	BX.Tasks.Kanban.BulkActions.prototype = {
		init: function()
		{
			const items = [];
			const selectStageItem = this.createSelectStageItem();
			if (selectStageItem)
			{
				this.hasStageSelectionCommand = true;
				items.push(selectStageItem);
			}
			const stageItem = this.createStageItem();
			if (stageItem)
			{
				items.push(stageItem);
			}

			this.getActions().forEach(function(action) {
				items.push(this.createActionItem(action));
			}.bind(this));

			this.panel = new BX.UI.ActionPanel({
				renderTo: function() {
					return document.querySelector('.page-navigation')
						|| document.querySelector('.tasks-kanban-action-panel')
						|| document.getElementById('uiToolbarContainer')
						|| document.querySelector('.pagetitle-wrap')
					;
				},
				removeLeftPosition: true,
				maxHeight: PANEL_HEIGHT,
				parentPosition: 'bottom',
				autoHide: false,
			});
			this.panel.resetAllSection = function() {
				if (!this.isSelectionLocked())
				{
					this.grid.clearSelection();
				}
			}.bind(this);
			this.panel.draw();
			BX.adjust(this.panel.getPanelContainer(), {
				dataset: POPUP_DATASET,
			});
			this.panel.addItems(items);
		},

		canSelectStage: function()
		{
			const gridData = this.grid.getData();
			const bulkActions = gridData.bulkActions;
			const board = this.getStageBoard();
			const selection = this.getSelectionPayload();

			return selection.mode === 'explicit'
				&& gridData.kanbanType !== 'TL'
				&& bulkActions
				&& bulkActions.enabled === true
				&& this.isStageSelectionBoardSupported(board)
				&& this.getSelectedStageId() !== null
			;
		},

		getSelectionPayload: function()
		{
			return typeof this.grid.getSelectionPayload === 'function'
				? this.grid.getSelectionPayload()
				: { mode: 'explicit' }
			;
		},

		isStageSelectionActionSupported: function(actionId)
		{
			return STAGE_SELECTION_ACTION_IDS.has(String(actionId));
		},

		isStageSelectionBoardSupported: function(board)
		{
			const stagesEntityId = board ? Number(board.stagesEntityId) : 0;

			return board !== null
				&& board.action === 'setstage'
				&& ['group', 'personal', 'sprint'].includes(board.boardMode)
				&& Number.isInteger(stagesEntityId)
				&& stagesEntityId > 0
			;
		},

		shouldRebuildForSelection: function()
		{
			return this.hasStageSelectionCommand !== this.canSelectStage();
		},

		getSelectedStageId: function()
		{
			const selectedItems = this.grid.getSelectedItems();
			if (selectedItems.length === 0)
			{
				return null;
			}

			if (typeof selectedItems[0].getColumn !== 'function')
			{
				return null;
			}

			const firstColumn = selectedItems[0].getColumn();
			const sourceStageId = firstColumn ? firstColumn.getId() : null;
			if (sourceStageId === null || sourceStageId === undefined)
			{
				return null;
			}

			return selectedItems.every((item) => {
				if (typeof item.getColumn !== 'function')
				{
					return false;
				}

				const column = item.getColumn();

				return column && String(column.getId()) === String(sourceStageId);
			}) ? sourceStageId : null;
		},

		getStageSelection: function()
		{
			if (!this.canSelectStage())
			{
				return null;
			}

			const board = this.getStageBoard();

			return {
				mode: 'stage',
				sourceStageId: this.getSelectedStageId(),
				stagesEntityId: board.stagesEntityId,
				boardMode: board.boardMode,
				groupId: this.grid.groupId,
				ownerId: this.grid.ownerId,
				sprintId: Number(board.sprintId) || 0,
				parentTaskId: Number(this.grid.getParentTaskId()) || 0,
			};
		},

		createSelectStageItem: function()
		{
			if (!this.canSelectStage())
			{
				return null;
			}

			return {
				id: 'select-stage',
				text: BX.message('TASKS_KANBAN_PANEL_SELECT_STAGE'),
				dataset: {
					testid: 'tasks-kanban-bulk-action-select-stage',
				},
				onclick: function(event, menuItem) {
					const selection = this.getStageSelection();
					this.closeMenu(menuItem);
					if (selection === null || typeof this.grid.setStageSelection !== 'function')
					{
						return;
					}

					this.grid.setStageSelection(selection);
					this.grid.rebuildActionPanel();
				}.bind(this),
			};
		},

		getActions: function()
		{
			const bulkActions = this.grid.getData().bulkActions;
			const actions = bulkActions && Array.isArray(bulkActions.items) ? bulkActions.items : [];
			if (this.getSelectionPayload().mode !== 'stage')
			{
				return actions;
			}

			return actions.filter((action) => this.isStageSelectionActionSupported(action.id));
		},

		createStageItem: function()
		{
			const gridData = this.grid.getData();
			const board = this.getStageBoard();
			const selection = this.getSelectionPayload();
			if (
				gridData.kanbanType === 'TL'
				|| !gridData.rights
				|| gridData.rights.canSortItem !== true
				|| board === null
				|| (
					selection.mode === 'stage'
					&& !this.isStageSelectionActionSupported(board.action)
				)
			)
			{
				return null;
			}

			return {
				id: 'stage',
				text: BX.message('TASKS_KANBAN_PANEL_STAGE'),
				dataset: {
					testid: 'tasks-kanban-bulk-action-stage',
				},
				submenuOptions: SUBMENU_OPTIONS,
				items: this.grid.getColumns().map(function(column) {
					const columnId = column.getId();
					const columnName = column.getName();

					return {
						id: String(columnId),
						text: columnName,
						dataset: {
							testid: `tasks-kanban-bulk-stage-${columnId}`,
						},
						onclick: function(event, menuItem) {
							const selectedIdsSnapshot = this.getSelectedIdsSnapshot();
							this.closeMenu(menuItem);
							this.onStageChange(columnId, selectedIdsSnapshot);
						}.bind(this),
					};
				}.bind(this)),
			};
		},

		createActionItem: function(action)
		{
			const parameters = Array.isArray(action.parameters) ? action.parameters : [];
			const item = {
				id: String(action.id),
				text: String(action.text || ''),
				dataset: {
					testid: `tasks-kanban-bulk-action-${action.id}`,
				},
			};

			if (parameters.length === 1 && parameters[0].type === 'select')
			{
				item.submenuOptions = SUBMENU_OPTIONS;
				item.items = this.createSelectMenuItems(action, parameters[0]);

				return item;
			}

			item.onclick = function(event, menuItem) {
				const selectedIdsSnapshot = this.getSelectedIdsSnapshot();
				if (parameters.length === 0)
				{
					this.closeMenu(menuItem);
					this.closeAuxiliaryPopups();
					this.onAction(action.id, {}, selectedIdsSnapshot);

					return;
				}

				const targetNode = menuItem && menuItem.menuWindow
					? this.getMoreButtonNode() || this.panel.getPanelContainer()
					: event && event.currentTarget
					? event.currentTarget
					: this.panel.getPanelContainer()
				;
				this.closeMenu(menuItem);

				return this.openActionParameters(action, targetNode, selectedIdsSnapshot);
			}.bind(this);

			return item;
		},

		createSelectMenuItems: function(action, parameter)
		{
			const options = Array.isArray(parameter.options) ? parameter.options : [];

			return options.map(function(option, index) {
				return {
					text: String(option.text || ''),
					dataset: {
						testid: `tasks-kanban-bulk-action-${action.id}-option-${index}`,
					},
					onclick: function(event, menuItem) {
						const selectedIdsSnapshot = this.getSelectedIdsSnapshot();
						this.closeMenu(menuItem);
						const parameters = {};
						parameters[parameter.name] = option.value;
						this.closeAuxiliaryPopups();
						this.onAction(action.id, parameters, selectedIdsSnapshot);
					}.bind(this),
				};
			}.bind(this));
		},

		openActionParameters: function(action, targetNode, selectedIdsSnapshot)
		{
			this.closeAuxiliaryPopups();

			const parameters = Array.isArray(action.parameters) ? action.parameters : [];
			if (parameters.length === 1 && parameters[0].type === 'date')
			{
				return this.openCalendar(targetNode, function(value) {
					const values = {};
					values[parameters[0].name] = value;
					this.onAction(action.id, values, selectedIdsSnapshot);
				}.bind(this));
			}

			if (parameters.length === 1 && this.isEntityParameter(parameters[0]))
			{
				return this.openEntitySelector(parameters[0].type, targetNode, function(value) {
					const values = {};
					values[parameters[0].name] = value;
					this.onAction(action.id, values, selectedIdsSnapshot);
				}.bind(this));
			}

			return this.openParameterPopup(action, targetNode, selectedIdsSnapshot);
		},

		openParameterPopup: function(action, targetNode, selectedIdsSnapshot)
		{
			this.destroyParameterPopup();

			const controls = action.parameters
				.map(function(parameter) {
					return this.createParameterControl(parameter);
				}.bind(this))
				.filter(function(control) {
					return control !== null;
				})
			;
			if (controls.length !== action.parameters.length)
			{
				return;
			}

			const content = BX.create('div', {
				attrs: {
					'data-element': 'kanban-element',
				},
				style: {
					display: 'flex',
					flexDirection: 'column',
					gap: '12px',
					minWidth: '280px',
					padding: '16px',
				},
				children: controls.map(function(control) {
					return control.container;
				}),
			});
			const applyButton = BX.create('button', {
				props: {
					type: 'button',
				},
				text: BX.message('UI_BUTTONS_APPLY_BTN_TEXT') || action.text,
			});
			BX.bind(applyButton, 'click', function() {
				const values = {};
				for (let index = 0; index < controls.length; index++)
				{
					const value = controls[index].getValue();
					if (value === null || value === '')
					{
						return;
					}

					values[controls[index].name] = value;
				}

				this.onAction(action.id, values, selectedIdsSnapshot);
				this.closeAuxiliaryPopups();
			}.bind(this));
			content.appendChild(applyButton);

			this.parameterPopup = new BX.Main.Popup({
				bindElement: targetNode,
				content: content,
				maxWidth: 360,
				ariaLabel: String(action.text || ''),
				autoHide: false,
				closeByEsc: true,
				closeIcon: true,
				cacheable: false,
				focusTrap: true,
			});
			this.markPopup(this.parameterPopup.getPopupContainer());
			this.parameterPopup.show();
		},

		createParameterControl: function(parameter)
		{
			const control = this.createControl(parameter);
			if (!control)
			{
				return null;
			}
			const label = String(parameter.text || parameter.name || '');

			const container = BX.create('div', {
				style: {
					display: 'flex',
					flexDirection: 'column',
					gap: '4px',
				},
				children: [
					BX.create('span', {
						text: label,
					}),
					control.node,
				],
			});

			return {
				name: parameter.name,
				container: container,
				getValue: control.getValue,
			};
		},

		createControl: function(parameter)
		{
			const label = String(parameter.text || parameter.name || '');
			if (parameter.type === 'number')
			{
				const input = BX.create('input', {
					attrs: {
						type: 'number',
						name: parameter.name,
						'aria-label': label,
					},
				});

				return {
					node: input,
					getValue: function() {
						return input.value === '' ? null : Number(input.value);
					},
				};
			}

			if (parameter.type === 'select')
			{
				const select = BX.create('select', {
					attrs: {
						name: parameter.name,
						'aria-label': label,
					},
					children: (Array.isArray(parameter.options) ? parameter.options : []).map(function(option) {
						return BX.create('option', {
							attrs: {
								value: option.value,
							},
							text: option.text,
						});
					}),
				});

				return {
					node: select,
					getValue: function() {
						return select.value;
					},
				};
			}

			if (parameter.type === 'date')
			{
				const input = BX.create('input', {
					attrs: {
						type: 'text',
						name: parameter.name,
						readonly: 'readonly',
						'aria-label': label,
					},
				});
				let value = null;
				const openDatePicker = function() {
					this.openCalendar(input, function(selectedValue) {
						value = selectedValue;
						input.value = selectedValue;
					});
				}.bind(this);
				BX.bind(input, 'click', openDatePicker);
				BX.bind(input, 'keydown', function(event) {
					if (event.key === 'Enter' || event.key === ' ')
					{
						event.preventDefault();
						openDatePicker();
					}
				});

				return {
					node: input,
					getValue: function() {
						return value;
					},
				};
			}

			if (this.isEntityParameter(parameter))
			{
				const button = BX.create('button', {
					props: {
						type: 'button',
					},
					attrs: {
						'aria-label': label,
					},
					text: label,
				});
				let value = null;
				BX.bind(button, 'click', function() {
					this.openEntitySelector(parameter.type, button, function(selectedValue, title) {
						value = selectedValue;
						button.textContent = title || String(selectedValue);
					});
				}.bind(this));

				return {
					node: button,
					getValue: function() {
						return value;
					},
				};
			}

			return null;
		},

		openCalendar: function(targetNode, onSelect)
		{
			this.destroySelectorDialog();
			this.closeCalendar();
			this.calendar = BX.calendar({
				node: targetNode,
				bTime: true,
				bCompatibility: false,
				callback: function(value) {
					onSelect(BX.calendar.ValueToString(value, true));
				}.bind(this),
			});

			if (this.calendar && this.calendar.popup)
			{
				this.markPopup(this.calendar.popup.getPopupContainer());
			}
		},

		openEntitySelector: function(type, targetNode, onSelect)
		{
			this.closeCalendar();
			this.destroySelectorDialog();
			const revision = this.popupRevision;

			return BX.Runtime.loadExtension(
				type === 'tag' ? 'tasks.entity-selector' : 'ui.entity-selector',
			)
				.then(function() {
					if (this.isDestroyed || this.popupRevision !== revision)
					{
						return;
					}

					this.selectorDialog = new BX.UI.EntitySelector.Dialog({
						targetNode: targetNode,
						enableSearch: true,
						multiple: false,
						dropdownMode: true,
						...(type === 'tag' ? {
							searchOptions: { allowCreateItem: true },
							footer: BX.Tasks.EntitySelector.Footer,
							footerOptions: {
								groupId: Number(this.grid.groupId) || 0,
								canCreateTag: true,
							},
						} : {}),
						entities: this.getSelectorEntities(type),
						events: {
							'Search:onItemCreateAsync': function(event) {
								if (type !== 'tag')
								{
									return;
								}
								const query = event.getData().searchQuery.getQuery().trim();
								if (!query)
								{
									return;
								}
								event.getTarget().addItem({
									id: query,
									entityId: 'task-tag',
									title: query,
									tabs: 'all',
								}).select();
							},
							'onShow': function(event) {
								this.markPopup(event.getTarget().getPopup().getPopupContainer());
							}.bind(this),
							'Item:onSelect': function(event) {
								const item = event.getData().item;
								event.getTarget().hide();
								onSelect(this.getSelectorValue(type, item), item.getTitle());
							}.bind(this),
						},
					});
					this.selectorDialog.show();
				}.bind(this))
				.catch(function(error) {
					if (!this.isDestroyed && this.popupRevision === revision)
					{
						this.showError(error);
					}
				}.bind(this))
			;
		},

		getSelectorEntities: function(type)
		{
			if (type === 'tag')
			{
				return [{ id: 'task-tag', options: { groupId: Number(this.grid.groupId) || 0 } }];
			}

			if (type === 'user')
			{
				return [
					{
						id: 'user',
						options: {
							emailUsers: true,
							networkUsers: this.grid.networkEnabled,
							extranetUsers: true,
							myEmailUsers: true,
							analyticsSource: 'tasks',
						},
					},
				];
			}

			if (type === 'group')
			{
				return [{ id: 'project' }];
			}

			if (type === 'flow')
			{
				return [
					{
						id: 'flow',
						options: {
							onlyActive: true,
						},
						dynamicLoad: true,
						dynamicSearch: true,
					},
				];
			}

			if (type === 'crm')
			{
				return ['deal', 'contact', 'company', 'lead', 'smart_invoice', 'dynamic_multiple']
					.map(function(entityId) {
						return {
							id: entityId,
							dynamicLoad: true,
							dynamicSearch: true,
							dynamicSearchMatchMode: 'all',
							options: {
								showTab: true,
								allowAllCategories: true,
							},
						};
					})
				;
			}

			return [];
		},

		getSelectorValue: function(type, item)
		{
			if (type === 'tag')
			{
				return String(item.getTitle());
			}

			if (type !== 'crm')
			{
				return Number(item.getId());
			}

			const entityId = item.getEntityId();
			if (CRM_ENTITY_PREFIXES[entityId])
			{
				return CRM_ENTITY_PREFIXES[entityId] + '_' + item.getId();
			}

			const parts = String(item.getId()).split(':');

			return parts.length === 2
				? 'T' + Number(parts[0]).toString(16) + '_' + parts[1]
				: String(item.getId())
			;
		},

		isEntityParameter: function(parameter)
		{
			return ['user', 'group', 'flow', 'crm', 'tag'].indexOf(parameter.type) !== -1;
		},

		closeMenu: function(menuItem)
		{
			if (menuItem && menuItem.menuWindow && typeof menuItem.menuWindow.close === 'function')
			{
				menuItem.menuWindow.close();
			}
		},

		/**
		 * An item of the "more" menu dies with the menu, so popups opened from there anchor to the
		 * "more" button. Reading the layout instead of getMoreBlock() keeps a detached node from
		 * being created when the panel has no overflow block.
		 */
		getMoreButtonNode: function()
		{
			return this.panel && this.panel.layout ? this.panel.layout.more : null;
		},

		getSelectedIdsSnapshot: function()
		{
			return Object.freeze([...this.grid.getSelectedItemIds()]);
		},

		markPopup: function(container)
		{
			if (container)
			{
				container.setAttribute('data-element', 'kanban-element');
			}
		},

		getStageDeletionTargets: function(sourceColumn)
		{
			return this.grid.getColumns().filter((column) => {
				const columnId = Number(column.getId());

				return String(column.getId()) !== String(sourceColumn.getId())
					&& Number.isInteger(columnId)
					&& columnId > 0
					&& column.canAddItems()
				;
			});
		},

		openMoveAndDeleteStageDialog: function(sourceColumn, initiator, onConfirm)
		{
			if (this.isDestroyed || this.stageDeletionDialog || this.stageDeletionDialogPromise)
			{
				return this.stageDeletionDialogPromise || Promise.resolve(this.stageDeletionDialog);
			}

			this.stageDeletionDialogPromise = BX.Runtime.loadExtension([
				'ui.system.dialog',
				'ui.system.radiobutton',
				'ui.system.typography',
				'ui.buttons',
			]).then((exports) => {
				if (this.isDestroyed)
				{
					return null;
				}

				const { Dialog, RadioButton, Text, Button, CancelButton, ButtonSize, AirButtonStyle } = exports;
				const targets = this.getStageDeletionTargets(sourceColumn);
				const content = BX.create('div', {
					attrs: {
						className: 'tasks-kanban-stage-deletion-dialog',
						'data-testid': 'tasks-kanban-move-and-delete-dialog',
					},
				});
				content.append(Text.render(BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_DESCRIPTION')));

				let targetStageId = null;
				let confirmed = false;
				let dialog = null;
				const confirmButton = new Button({
					text: BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_CONFIRM'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					disabled: true,
					dataset: { testid: 'tasks-kanban-move-and-delete-submit' },
					onclick: () => {
						if (targetStageId === null || typeof onConfirm !== 'function')
						{
							return;
						}

						confirmed = true;
						dialog.hide();
						onConfirm(targetStageId);
					},
				});

				if (targets.length === 0)
				{
					content.append(BX.create('div', {
						attrs: { className: 'tasks-kanban-stage-deletion-dialog__empty' },
						children: [Text.render(BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_NO_TARGET'))],
					}));
				}
				else
				{
					const targetList = BX.create('div', {
						attrs: { className: 'tasks-kanban-stage-deletion-dialog__targets' },
					});
					targets.forEach((column) => {
						const columnId = Number(column.getId());
						const radio = new RadioButton({
							group: `tasks-kanban-stage-deletion-${sourceColumn.getId()}`,
							attributes: {
								value: String(columnId),
								'data-testid': `tasks-kanban-move-and-delete-target-${columnId}`,
							},
							onChange: ({ checked }) => {
								if (checked)
								{
									targetStageId = columnId;
									confirmButton.setDisabled(false);
								}
							},
						});
						const target = radio.render();
						target.classList.add('tasks-kanban-stage-deletion-dialog__target');
						target.append(Text.render(String(column.getName())));
						targetList.append(target);
					});
					content.append(targetList);
				}

				dialog = new Dialog({
					title: BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_TITLE'),
					content,
					hasOverlay: true,
					disableScrolling: true,
					closeByEsc: true,
					closeByClickOutside: true,
					width: 520,
					centerButtons: [
						confirmButton,
						new CancelButton({
							text: BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_CANCEL'),
							size: ButtonSize.LARGE,
							style: AirButtonStyle.PLAIN,
							useAirDesign: true,
							dataset: { testid: 'tasks-kanban-move-and-delete-cancel' },
							onclick: () => dialog.hide(),
						}),
					],
					events: {
						onAfterHide: () => {
							if (this.stageDeletionDialog === dialog)
							{
								this.stageDeletionDialog = null;
							}
							if (!confirmed && initiator && initiator.isConnected)
							{
								initiator.focus();
							}
						},
					},
				});
				this.stageDeletionDialog = dialog;
				dialog.show();
				const dialogContainer = content.closest('.ui-system-dialog');
				if (dialogContainer)
				{
					dialogContainer.setAttribute('role', 'dialog');
					dialogContainer.setAttribute('aria-modal', 'true');
					dialogContainer.setAttribute(
						'aria-label',
						BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_TITLE'),
					);
					dialogContainer.querySelector('.ui-system-dialog__header-close-btn')?.setAttribute(
						'aria-label',
						BX.message('TASKS_KANBAN_STAGE_DELETE_DIALOG_CLOSE'),
					);
					const focusTarget = content.querySelector('input[type="radio"]')
						|| dialogContainer.querySelector('[data-testid="tasks-kanban-move-and-delete-cancel"]')
					;
					focusTarget?.focus();
				}

				return dialog;
			}).catch((error) => {
				this.showError(error);

				return null;
			}).finally(() => {
				this.stageDeletionDialogPromise = null;
			});

			return this.stageDeletionDialogPromise;
		},

		runMoveAndDeleteStage: function(sourceColumn, targetStageId, initiator)
		{
			if (this.isDestroyed || this.stageDeletionOperation)
			{
				return null;
			}

			const board = this.getStageBoard();
			if (!this.isStageSelectionBoardSupported(board))
			{
				return null;
			}

			const eventGuid = this.createOperationGuid();
			const operation = {
				process: null,
				lastResult: null,
				stageDeleted: false,
				focusTarget: null,
				resyncPromise: null,
				finalization: null,
			};
			this.stageDeletionOperation = operation;

			try
			{
				operation.process = new BX.Tasks.GroupActionExecutor().execute({
					action: 'moveanddeletestage',
					selection: {
						mode: 'stage',
						sourceStageId: sourceColumn.getId(),
						stagesEntityId: board.stagesEntityId,
						boardMode: board.boardMode,
						sprintId: Number(board.sprintId) || 0,
						parentTaskId: Number(this.grid.getParentTaskId()) || 0,
					},
					groupId: this.grid.groupId,
					ownerId: this.grid.ownerId,
					forAll: 'N',
					parameters: {
						targetStageId,
						stagesEntityId: board.stagesEntityId,
						boardMode: board.boardMode,
						'META::EVENT_GUID': eventGuid,
					},
					onStep: (state, result) => {
						operation.lastResult = result;
						this.resyncStageDeletion(operation, state);
					},
					onFinish: () => this.completeStageDeletion(operation, sourceColumn),
					onClose: () => this.finalizeStageDeletion(operation, sourceColumn, initiator),
				});

				return operation.process;
			}
			catch (error)
			{
				this.stageDeletionOperation = null;
				this.showError(error);
				this.restoreStageDeletionFocus(initiator, false, null);

				return null;
			}
		},

		completeStageDeletion: function(operation, sourceColumn)
		{
			const result = operation.lastResult;
			if (
				operation.stageDeleted
				|| !result
				|| result.STATUS !== 'COMPLETED'
				|| result.stageDeleted !== true
			)
			{
				return false;
			}

			operation.stageDeleted = true;
			operation.focusTarget = this.getStageDeletionSuccessFocus(sourceColumn);
			if (this.grid.isGroupingMode())
			{
				this.grid.removeColumnsByIdFromNeighborGrids(sourceColumn.getId());
			}
			this.grid.removeColumn(sourceColumn);

			return true;
		},

		resyncStageDeletion: function(operation, state)
		{
			const shouldResync = ['COMPLETED', 'ERROR'].includes(state)
				|| (state === 'CANCELING' && Boolean(operation.lastResult))
			;
			if (operation.resyncPromise || !shouldResync)
			{
				return operation.resyncPromise;
			}

			operation.resyncPromise = Promise.resolve()
				.then(() => {
					if (this.isDestroyed || this.grid.isDestroyed)
					{
						return false;
					}

					return this.resyncBoard({ retryOnReload: true });
				})
				.then((succeeded) => {
					if (succeeded === false && !this.isDestroyed && !this.grid.isDestroyed)
					{
						this.showError(false);
					}

					return succeeded;
				})
				.catch((error) => {
					if (!this.isDestroyed && !this.grid.isDestroyed)
					{
						this.showError(error);
					}

					return false;
				})
			;

			return operation.resyncPromise;
		},

		finalizeStageDeletion: function(operation, sourceColumn, initiator)
		{
			if (!operation.finalization)
			{
				const processState = typeof operation.process?.getState === 'function'
					? operation.process.getState()
					: null
				;
				this.resyncStageDeletion(operation, processState);
				operation.finalization = Promise.resolve(operation.resyncPromise).then(() => {
					this.restoreStageDeletionFocus(
						initiator,
						operation.stageDeleted,
						operation.focusTarget,
					);
				}).finally(() => {
					if (this.stageDeletionOperation === operation)
					{
						this.stageDeletionOperation = null;
					}
				});
			}

			return operation.finalization;
		},

		getStageDeletionSuccessFocus: function(sourceColumn)
		{
			const columns = this.grid.getColumns();
			const sourceIndex = columns.indexOf(sourceColumn);
			const targetColumn = columns[sourceIndex + 1] || columns[sourceIndex - 1] || null;

			return targetColumn && typeof targetColumn.getTitleContainer === 'function'
				? targetColumn.getTitleContainer()
				: null
			;
		},

		restoreStageDeletionFocus: function(initiator, stageDeleted, successTarget)
		{
			if (!stageDeleted && initiator && initiator.isConnected)
			{
				initiator.focus();

				return;
			}

			if (!stageDeleted)
			{
				return;
			}

			if (successTarget && successTarget.isConnected)
			{
				successTarget.focus();
			}
		},

		onAction(actionId, parameters, selectedIdsSnapshot)
		{
			if (this.isDestroyed || this.isSelectionLocked())
			{
				return null;
			}

			const selectedIds = Array.isArray(selectedIdsSnapshot)
				? [...selectedIdsSnapshot]
				: [...this.grid.getSelectedItemIds()]
			;
			const selection = this.getSelectionPayload();
			const isStageSelection = selection.mode === 'stage';
			if (isStageSelection && !this.isStageSelectionActionSupported(actionId))
			{
				return null;
			}
			if (!isStageSelection && selectedIds.length === 0)
			{
				return null;
			}
			if (!isStageSelection && actionId === 'complete' && this.canRunScrumCompletion())
			{
				const finishColumn = this.getScrumFinishColumn();
				if (!finishColumn)
				{
					this.showError(new Error(BX.message('TASK_LIST_TASK_ACTION_DENIED_V2')));

					return null;
				}

				return this.onScrumFinish(finishColumn.getId(), selectedIds);
			}

			const eventGuid = this.createOperationGuid();
			this.registerLocalOperation(eventGuid, selectedIds);
			const operation = this.beginOperation();

			try
			{
				const groupActions = new BX.Tasks.GroupActionExecutor();

				return groupActions.execute({
					action: actionId,
					...(isStageSelection ? { selection } : { selectedIds }),
					groupId: this.grid.groupId,
					ownerId: this.grid.ownerId,
					forAll: 'N',
					...(
						(actionId === 'setstage' && !isStageSelection) || actionId === 'addtag'
							? { selectedIdsChunkSize: actionId === 'addtag' ? 20 : TASKS_REFRESH_CHUNK_SIZE }
							: {}
					),
					parameters: {
						...parameters,
						'META::EVENT_GUID': eventGuid,
					},
					onStart: () => { operation.started = true; },
					onFinish: () => {
						operation.started = true;

						return this.finalizeOperation(operation, selectedIds);
					},
					onClose: () => this.finalizeOperation(operation, selectedIds),
				});
			}
			catch (error)
			{
				this.finalizeOperation(operation, selectedIds);
				this.showError(error);

				return null;
			}
		},

		beginOperation()
		{
			const operation = { started: false, finalization: null };
			this.activeOperation = operation;
			this.setSelectionLocked(true);

			return operation;
		},

		finalizeOperation(operation, taskIds, clearSelection = true, completedTaskIds = [])
		{
			if (!operation.finalization)
			{
				operation.finalization = Promise.resolve()
					.then(() => operation.started ? this.finishAction(taskIds, clearSelection) : false)
					.then((updated) => {
						if (updated && !clearSelection && !this.isDestroyed)
						{
							this.unselectTaskIds(completedTaskIds);
						}

						return updated;
					})
					.finally(() => {
						if (this.activeOperation === operation)
						{
							this.activeOperation = null;
							this.setSelectionLocked(false);
						}
					});
			}

			return operation.finalization;
		},

		finishAction(selectedIds, clearSelection = true)
		{
			return Promise.resolve()
				.then(() => this.getUpdatedTasksData(selectedIds))
				.then((tasksData) => {
					if (this.isDestroyed || this.grid.isDestroyed)
					{
						return false;
					}

					if (typeof this.grid.updateItemsState === 'function')
					{
						this.grid.updateItemsState(tasksData);
					}
					else
					{
						tasksData.forEach((taskData, taskId) => {
							this.grid.updateItemState(taskId, taskData);
						});
					}

					if (clearSelection)
					{
						this.grid.clearSelection();
						this.hide();
					}

					return true;
				})
				.catch((error) => {
					if (this.isDestroyed || this.grid.isDestroyed)
					{
						return false;
					}

					this.showError(error);

					return Promise.resolve(this.resyncBoard()).then(() => false);
				})
			;
		},

		/**
		 * Own pull events of the finished operation are already suppressed by eventGuid and are never
		 * replayed, so a failed targeted refresh leaves the board stale until it is reloaded as a whole.
		 */
		resyncBoard(options = {})
		{
			if (typeof this.grid.resyncBoard === 'function')
			{
				return this.grid.resyncBoard(options);
			}
		},

		getUpdatedTasksData(taskIds)
		{
			const normalizedTaskIds = [...new Set(
				(Array.isArray(taskIds) ? taskIds : [])
					.map((taskId) => parseInt(taskId, 10))
					.filter((taskId) => taskId > 0),
			)];
			const chunks = [];

			for (let index = 0; index < normalizedTaskIds.length; index += TASKS_REFRESH_CHUNK_SIZE)
			{
				chunks.push(
					normalizedTaskIds.slice(index, index + TASKS_REFRESH_CHUNK_SIZE),
				);
			}

			return chunks.reduce((sequence, chunk) => {
				return sequence.then((tasksData) => {
					return this.getUpdatedTasksDataChunk(chunk).then((taskMap) => {
						taskMap.forEach((taskData, taskId) => {
							tasksData.set(taskId, taskData);
						});

						return tasksData;
					});
				});
			}, Promise.resolve(new Map()));
		},

		getUpdatedTasksDataChunk(taskIds)
		{
			return this.grid.ajax('refreshListTasks', {
				taskIds,
				isScrum: this.grid.isScrumGrid() ? 'Y' : 'N',
				parentId: this.grid.getParentTaskId(),
			}).then((response) => {
				const data = response.data;
				if (!Array.isArray(data))
				{
					throw new Error('Kanban task refresh returned invalid data');
				}

				const tasksData = new Map(taskIds.map((taskId) => [taskId, null]));
				data.forEach((taskData) => {
					tasksData.set(parseInt(taskData.id, 10), taskData);
				});

				return tasksData;
			});
		},

		onStageChange: function(columnId, selectedIdsSnapshot)
		{
			if (this.isDestroyed || this.isSelectionLocked())
			{
				return null;
			}

			const selectedIds = Array.isArray(selectedIdsSnapshot)
				? [...selectedIdsSnapshot]
				: [...this.grid.getSelectedItemIds()]
			;
			const selection = this.getSelectionPayload();
			const isStageSelection = selection.mode === 'stage';
			if (!isStageSelection && selectedIds.length === 0)
			{
				return null;
			}

			this.closeAuxiliaryPopups();
			if (!isStageSelection && this.canRunScrumCompletion() && this.isScrumFinishColumn(columnId))
			{
				return this.onScrumFinish(columnId, selectedIds);
			}

			const board = this.getStageBoard();
			if (board === null)
			{
				return null;
			}

			return this.onAction(
				board.action,
				{
					stageId: columnId,
					stagesEntityId: board.stagesEntityId,
					boardMode: board.boardMode,
				},
				selectedIds,
			);
		},

		/**
		 * Board of the stage item as the component reported it. The server revalidates the whole
		 * context, so nothing here is a source of truth about the board.
		 */
		getStageBoard: function()
		{
			const bulkActions = this.grid.getData().bulkActions;
			const stage = bulkActions ? bulkActions.stage : null;

			return stage && stage.action ? stage : null;
		},

		onScrumFinish: function(columnId, selectedIds)
		{
			if (this.isDestroyed || this.isSelectionLocked())
			{
				return false;
			}

			const completedTaskIds = [];
			const attemptedTaskIds = [];
			const operation = this.beginOperation();
			try
			{
				operation.process = new BX.Tasks.GroupActionExecutor().execute({
					action: 'complete',
					selectedIds,
					groupId: this.grid.groupId,
					ownerId: this.grid.ownerId,
					forAll: 'N',
					execution: async ({ isStopped }) => {
						const shouldStop = () => isStopped() || this.isDestroyed || this.grid.isDestroyed;
						if (shouldStop())
						{
							return;
						}

						const snapshots = await this.loadCompletionSnapshots(selectedIds);
						for (const taskId of selectedIds)
						{
							if (shouldStop())
							{
								break;
							}

							let attempted = false;
							const result = await this.grid.runTaskCompletionFlow(taskId, (withChecklist = true) => {
								if (shouldStop())
								{
									return null;
								}

								attempted = true;
								operation.started = true;
								attemptedTaskIds.push(taskId);
								const eventGuid = this.createOperationGuid();
								this.registerLocalOperation(eventGuid, [taskId]);

								return this.moveScrumTask(taskId, columnId, eventGuid, withChecklist);
							}, snapshots.get(parseInt(taskId, 10)) || null);
							if (attempted && result && result.state === 'success')
							{
								completedTaskIds.push(taskId);
							}
							else
							{
								break;
							}
						}
					},
					onFinish: () => this.finalizeOperation(operation, attemptedTaskIds, false, completedTaskIds),
					onClose: () => this.finalizeOperation(operation, attemptedTaskIds, false, completedTaskIds),
				});

				return operation.process;
			}
			catch (error)
			{
				this.showError(error);
			}

			return this.finalizeOperation(operation, attemptedTaskIds, false, completedTaskIds);
		},

		loadCompletionSnapshots(taskIds)
		{
			if (typeof this.grid.loadCompletionSnapshots !== 'function')
			{
				return Promise.resolve(new Map());
			}

			return this.grid.loadCompletionSnapshots(
				taskIds.map((taskId) => parseInt(taskId, 10)).filter((taskId) => taskId > 0),
			);
		},

		moveScrumTask: function(taskId, columnId, eventGuid, completeWithChecklist = true)
		{
			return BX.Tasks.Kanban.Actions.moveTasks(
				this.grid,
				[taskId],
				columnId,
				eventGuid,
				completeWithChecklist,
			).then((response) => {
				const errors = response && Array.isArray(response.errors) ? response.errors : [];
				if (errors.length > 0)
				{
					return new Error(errors[errors.length - 1].message || String(errors[errors.length - 1]));
				}

				const data = response && response.data ? response.data : {};
				if (Array.isArray(data.notAllowedTaskIds) && data.notAllowedTaskIds.includes(Number(taskId)))
				{
					const message = data.warningText || BX.message('TASK_LIST_TASK_ACTION_DENIED_V2');
					const error = new Error(`${message} (${Number(taskId)})`);
					error.notAllowedTaskIds = [Number(taskId)];

					return error;
				}

				return null;
			}, (error) => error instanceof Error ? error : new Error(String(error)));
		},

		canRunScrumCompletion: function()
		{
			return this.grid.isScrumGrid()
				&& typeof this.grid.runTaskCompletionFlow === 'function'
			;
		},

		getScrumFinishColumn: function()
		{
			return this.grid.getColumns().find((column) => column.getType() === 'FINISH') || null;
		},

		isScrumFinishColumn: function(columnId)
		{
			const finishColumn = this.getScrumFinishColumn();

			return finishColumn !== null && String(finishColumn.getId()) === String(columnId);
		},

		unselectTaskIds: function(taskIds)
		{
			const taskIdSet = new Set(taskIds.map((taskId) => String(taskId)));
			[...this.grid.getSelectedItems()].forEach((item) => {
				if (taskIdSet.has(String(item.getId())))
				{
					item.unSelect();
				}
			});
		},

		setSelectionLocked: function(locked)
		{
			this.selectionLocked = locked === true;
		},

		isSelectionLocked: function()
		{
			return this.selectionLocked;
		},

		showError: function(error)
		{
			BX.Kanban.Utils.showErrorDialog(this.getErrorMessage(error), true);
		},

		getErrorMessage: function(error)
		{
			if (typeof error === 'string' && error !== '')
			{
				return error;
			}

			if (error && error.message)
			{
				return String(error.message);
			}

			// Rejected ajax responses carry the reason in errors[] and stringify to [object Object].
			const errors = error && Array.isArray(error.errors) ? error.errors : [];
			const lastError = errors.length > 0 ? errors[errors.length - 1] : null;
			if (lastError && lastError.message)
			{
				return String(lastError.message);
			}

			return BX.message('TASKS_KANBAN_PANEL_REFRESH_FAILED');
		},

		createOperationGuid()
		{
			operationCounter++;

			return `tasks-kanban-bulk-${Date.now()}-${operationCounter}`;
		},

		registerLocalOperation(eventGuid, taskIds)
		{
			if (typeof this.grid.registerLocalBulkOperation === 'function')
			{
				this.grid.registerLocalBulkOperation(eventGuid, taskIds);
			}
		},

		show: function()
		{
			if (!this.panel)
			{
				return;
			}

			const selectedCount = typeof this.grid.getSelectionTotal === 'function'
				? this.grid.getSelectionTotal()
				: this.grid.getSelectedItems().length
			;
			this.panel.setTotalSelectedItems(selectedCount);
			if (selectedCount > 0)
			{
				this.panel.showPanel();
			}
		},

		hide: function()
		{
			this.closeAuxiliaryPopups();
			if (this.panel)
			{
				this.panel.hidePanel();
			}
		},

		setTotalSelectedItems: function(count)
		{
			if (!this.panel)
			{
				return;
			}

			this.panel.setTotalSelectedItems(count);
			if (count === 0)
			{
				this.hide();
			}
		},

		destroyParameterPopup: function()
		{
			if (this.parameterPopup)
			{
				this.parameterPopup.destroy();
				this.parameterPopup = null;
			}
		},

		destroySelectorDialog: function()
		{
			this.popupRevision = (this.popupRevision || 0) + 1;
			if (this.selectorDialog)
			{
				this.selectorDialog.destroy();
				this.selectorDialog = null;
			}
		},

		closeCalendar: function()
		{
			if (this.calendar && this.calendar.popup)
			{
				this.calendar.popup.close();
			}

			this.calendar = null;
		},

		closeAuxiliaryPopups: function()
		{
			this.destroySelectorDialog();
			this.closeCalendar();
			this.destroyParameterPopup();
		},

		destroy: function()
		{
			this.isDestroyed = true;
			if (this.stageDeletionDialog)
			{
				this.stageDeletionDialog.hide();
				this.stageDeletionDialog = null;
			}
			if (this.activeOperation && this.activeOperation.process)
			{
				this.activeOperation.process.closeDialog();
			}
			if (this.stageDeletionOperation && this.stageDeletionOperation.process)
			{
				this.stageDeletionOperation.process.closeDialog();
			}
			this.closeAuxiliaryPopups();
			if (this.panel)
			{
				this.panel.destroy();
				this.panel = null;
			}
		},
	};

})();
