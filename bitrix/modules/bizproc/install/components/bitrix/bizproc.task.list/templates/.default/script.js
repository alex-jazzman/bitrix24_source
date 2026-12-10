/* eslint-disable */
(function (main_core, ui_entitySelector, bizproc_a11y) {
	'use strict';

	const PLACEHOLDER_SELECTOR = '[data-role="bp-air-alert"]';
	const MOUNTED_ATTRIBUTE$1 = 'data-bp-air-mounted';

	/**
	 * Shows the errors of the list in the Air view: the server leaves a placeholder with the text of the error, the
	 * alert of ui is drawn in it once.
	 */
	function mountAirAlerts(root) {
		const placeholders = [...root.querySelectorAll(`${PLACEHOLDER_SELECTOR}:not([${MOUNTED_ATTRIBUTE$1}])`)];
		const mounts = [];
		for (const placeholder of placeholders) {
			main_core.Dom.attr(placeholder, MOUNTED_ATTRIBUTE$1, 'Y');
			const message = placeholder.dataset.message ?? '';
			if (main_core.Type.isStringFilled(message.trim())) {
				mounts.push([placeholder, message]);
			}
		}
		if (mounts.length === 0) {
			return Promise.resolve();
		}
		return main_core.Runtime.loadExtension('ui.system.alert').then(({
			Alert,
			AlertDesign
		}) => {
			for (const [placeholder, message] of mounts) {
				// a string is put into the alert as a text: the server gives the error without its tags
				const alert = new Alert({
					design: AlertDesign.tintedAlert,
					content: message
				});
				main_core.Dom.append(alert.render(), placeholder);
			}
		});
	}

	const CONTAINER_SELECTOR = '[data-role="bp-air-task-buttons"]';
	const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';
	/**
	 * Draws the decision buttons of the running tasks of the list in the Air view: the server leaves a container with
	 * the data of the task in a row, the view of bizproc.task draws the buttons in it. A container is drawn once, so the
	 * list mounts at every update of the grid.
	 */
	function mountAirTaskButtons(root, options) {
		const containers = [...root.querySelectorAll(`${CONTAINER_SELECTOR}:not([${MOUNTED_ATTRIBUTE}])`)];
		const mounts = [];
		for (const container of containers) {
			// the mark goes first: the next update of the grid must not draw the buttons a second time while they load
			main_core.Dom.attr(container, MOUNTED_ATTRIBUTE, 'Y');
			const task = readTask(container);
			if (task) {
				mounts.push([container, task]);
			}
		}
		if (mounts.length === 0) {
			return Promise.resolve();
		}
		return main_core.Runtime.loadExtension('bizproc.task').then(({
			InlineTaskView,
			Task
		}) => {
			for (const [container, task] of mounts) {
				const view = new InlineTaskView({
					task: new Task({
						id: task.id,
						name: task.name,
						url: task.url,
						isInline: task.isInline,
						controls: {
							buttons: task.buttons.map(button => ({
								...button,
								onclick: createDecisionHandler(task, button, options.gridId)
							}))
						}
					}),
					useAirDesign: true,
					onDefaultButtonClick: createDefaultButtonHandler(task, options.reloadGrid)
				});
				const node = view.render();
				if (main_core.Type.isDomNode(node)) {
					main_core.Dom.append(node, container);
				}
			}
		});
	}
	function readTask(container) {
		let task = null;
		try {
			task = JSON.parse(container.dataset.task ?? '');
		} catch {
			return null;
		}
		if (!main_core.Type.isPlainObject(task) || !main_core.Type.isInteger(task.id) || task.id <= 0) {
			return null;
		}
		return {
			id: task.id,
			name: main_core.Type.isString(task.name) ? task.name : '',
			url: main_core.Type.isString(task.url) ? task.url : '',
			isInline: task.isInline === true,
			defaultAction: task.defaultAction === 'link' ? 'link' : 'popup',
			targetUserId: main_core.Type.isInteger(task.targetUserId) ? task.targetUserId : 0,
			buttons: main_core.Type.isArray(task.buttons) ? task.buttons.filter(button => main_core.Type.isPlainObject(button) && main_core.Type.isStringFilled(button.NAME)) : []
		};
	}

	/**
	 * The decision answers the task as the legacy button of the row did. The view calls it with the node of the Air
	 * button as the context, so the button shows the wait.
	 */
	function createDecisionHandler(task, button, gridId) {
		return function answer() {
			BX.Bizproc.doInlineTask({
				TASK_ID: task.id,
				[button.NAME]: button.VALUE
			}, () => BX.Main.gridManager.reload(gridId), this);
		};
	}

	/** «Приступить» opens the legacy window of the task; a task that has a page of its own is left to its link. */
	function createDefaultButtonHandler(task, reloadGrid) {
		if (task.defaultAction === 'link') {
			return null;
		}
		return (event, node) => {
			BX.Bizproc.showTaskPopup(task.id, reloadGrid, task.targetUserId, node);
		};
	}

	const namespace = main_core.Reflection.namespace('BX.Bizproc.Component');
	class TaskList {
		#gridId;
		#delegateToSelector;
		#delegateToUserId = 0;
		#useAirDesign = false;
		constructor(options) {
			this.#gridId = options.gridId;
			this.#useAirDesign = options.useAirDesign === true;
			this.#initSelectors();
		}
		#initSelectors() {
			const self = this;
			this.#delegateToSelector = new ui_entitySelector.TagSelector({
				multiple: false,
				tagMaxWidth: 180,
				events: {
					onTagAdd(event) {
						self.#delegateToUserId = parseInt(event.getData().tag.getId());
						if (!main_core.Type.isInteger(self.#delegateToUserId)) {
							self.#delegateToUserId = 0;
						}
					},
					onTagRemove() {
						self.#delegateToUserId = 0;
					}
				},
				dialogOptions: {
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true,
							inviteEmployeeLink: false
						}
					}]
				}
			});
		}
		init() {
			const delegateToWrapper = document.getElementById('ACTION_DELEGATE_TO_WRAPPER');
			if (delegateToWrapper) {
				if (this.#delegateToSelector.isRendered()) {
					main_core.Dom.append(this.#delegateToSelector.getOuterContainer(), delegateToWrapper);
				} else {
					this.#delegateToSelector.renderTo(delegateToWrapper);
				}
				main_core.Dom.attr(delegateToWrapper, {
					role: 'group',
					'aria-label': main_core.Loc.getMessage('BPATL_A11Y_DELEGATE_TO_LABEL')
				});
			}
			if (this.#useAirDesign) {
				this.#mountAirView();
			}
			this.#enhanceRows();
			this.subscribeGridEvents();
		}

		// the containers of the Air view are drawn by the server, a mounted one is marked and passed by
		#mountAirView() {
			const root = document.querySelector('.bp-task-list.--air');
			if (!main_core.Type.isDomNode(root)) {
				return;
			}
			mountAirAlerts(root);
			mountAirTaskButtons(root, {
				gridId: this.#gridId,
				reloadGrid: () => this.reloadGrid()
			});
		}

		// init() runs on every Grid::updated and from the reloadTable() callback, so
		// announcing there would speak twice per group action. A single filtered
		// subscription announces the update once, and only for this grid.
		#gridSubscription = null;
		subscribeGridEvents() {
			this.unsubscribeGridEvents();
			this.#gridSubscription = bizproc_a11y.subscribeGridUpdated(this.#gridId, () => bizproc_a11y.announce(main_core.Loc.getMessage('BPATL_A11Y_GRID_UPDATED')));
		}
		unsubscribeGridEvents() {
			this.#gridSubscription?.destroy();
			this.#gridSubscription = null;
		}
		destroy() {
			this.unsubscribeGridEvents();
		}
		#enhanceRows() {
			const container = this.getGrid()?.getContainer();
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			bizproc_a11y.enhanceGrid(container, {
				gridId: this.#gridId,
				rowActionsLabel: main_core.Loc.getMessage('BPATL_A11Y_ROW_ACTIONS_LABEL'),
				checkboxesFromTitle: true
			});
			const links = container.querySelectorAll('.bp-task a, .bp-comments a, .bp-btn-panel a');
			links.forEach(link => {
				if (main_core.Dom.hasClass(link, 'bizproc-a11y-focusable')) {
					return;
				}
				// rows bind their own inline click; empty handler adds only focus-visible styling
				bizproc_a11y.makeActivatable(link, () => {});
			});
			container.querySelectorAll('.bp-short-process-step').forEach(step => {
				if (!step.getAttribute('aria-label')) {
					main_core.Dom.attr(step, 'aria-label', main_core.Loc.getMessage('BPATL_A11Y_PROCESS_FACES_LABEL'));
				}
			});
			container.querySelectorAll('img:not([alt])').forEach(image => {
				// row images are decorative document icons, adjacent text carries the meaning
				main_core.Dom.attr(image, 'alt', '');
			});
		}
		applyActionPanelValues() {
			const grid = this.getGrid();
			const actionsPanel = grid?.getActionsPanel();
			if (grid && actionsPanel) {
				const data = {
					['action_all_rows_' + this.#gridId]: actionsPanel.getForAllCheckbox()?.checked ? 'Y' : 'N',
					ACTION_DELEGATE_TO_ID: this.#delegateToUserId,
					ID: grid.getRows().getSelectedIds()
				};
				for (const [key, value] of Object.entries(actionsPanel.getValues())) {
					data[key] = main_core.Type.isString(value) ? value.trim().replace(/^['"]+|['"]+$/g, '') : value;
				}
				this.getGrid()?.reloadTable('POST', data, () => this.init());
			}
		}
		reloadGrid() {
			const grid = this.getGrid();
			if (grid) {
				grid.reload();
			}
		}
		getGrid() {
			if (this.#gridId) {
				return BX.Main.gridManager && BX.Main.gridManager.getInstanceById(this.#gridId);
			}
			return null;
		}
	}
	namespace.TaskList = TaskList;

})(BX, BX.UI.EntitySelector, BX.Bizproc.A11y);
//# sourceMappingURL=script.js.map
