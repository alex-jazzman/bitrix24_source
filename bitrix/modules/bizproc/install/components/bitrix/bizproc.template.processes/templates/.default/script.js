/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
(function (exports, main_core) {
	'use strict';

	/** What a number becomes when nobody counted it: the cell does not make a zero up. */
	const NO_NUMBER$1 = '—';
	const STATE_PHRASES = {
		attention: 'BIZPROC_TEMPLATE_PROCESSES_STATE_ATTENTION',
		ok: 'BIZPROC_TEMPLATE_PROCESSES_STATE_OK',
		unknown: 'BIZPROC_TEMPLATE_PROCESSES_STATE_UNKNOWN'
	};
	const STATE_LABEL_STYLES = {
		attention: 'TINTED_WARNING',
		ok: 'TINTED_SUCCESS',
		unknown: 'TINTED_NO_ACCENT'
	};

	/**
	 * Lays out the state of a template as a label of the design system. A value the client does not know
	 * reads as "no data" rather than as a state the server never answered.
	 */
	function fillStateCell(cell, state) {
		const knownState = Object.keys(STATE_PHRASES).includes(state) ? state : 'unknown';
		const {
			Label,
			LabelStyle,
			LabelSize
		} = main_core.Reflection.getClass('BX.UI.System.Label');
		const label = new Label({
			value: main_core.Loc.getMessage(STATE_PHRASES[knownState]),
			style: LabelStyle[STATE_LABEL_STYLES[knownState]],
			size: LabelSize.SM
		});
		replaceValue(cell, label.render());
		settle(cell);
	}

	/**
	 * Lays out the number of the forgotten processes of a template. Only a positive number opens the list:
	 * a zero has nothing to show, and a missing number is a failed count, which is not a zero either.
	 */
	function fillForgottenCell(cell, forgotten, options) {
		if (main_core.Type.isNumber(forgotten) && forgotten > 0) {
			replaceValue(cell, renderOpenButton(templateIdOf(cell), options.format(forgotten), options.onOpen));
		} else {
			const text = forgotten === 0 ? main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_NONE') : NO_NUMBER$1;
			replaceValue(cell, null).textContent = text;
		}
		settle(cell);
	}
	function renderOpenButton(templateId, text, onOpen) {
		const {
			Button,
			AirButtonStyle,
			ButtonSize
		} = main_core.Reflection.getClass('BX.UI');
		const button = new Button({
			text,
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_ACCENT,
			size: ButtonSize.EXTRA_SMALL,
			noCaps: true,
			dataset: {
				role: 'open-forgotten'
			},
			// The cell stands inside the form of the grid, where a button without a type submits the form.
			props: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-label': main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_COUNT_LABEL', {
					'#COUNT#': text
				})
			},
			// The grid ticks the checkbox of a row on any click that bubbles up to the row, and Enter or Space
			// on the button clicks it as well: opening the list is not a choice of the row.
			onclick: (clickedButton, event) => {
				event.stopPropagation();
				if (main_core.Type.isFunction(onOpen)) {
					onOpen(button.getContainer(), templateId);
				}
			}
		});
		return button.render();
	}

	/** The server draws the value slot with a skeleton in it; a cell without the slot is filled as a whole. */
	function replaceValue(cell, node) {
		const slot = cell.querySelector('[data-role="value"]') ?? cell;
		main_core.Dom.clean(slot);
		if (node) {
			main_core.Dom.append(node, slot);
		}
		return slot;
	}
	function settle(cell) {
		main_core.Dom.attr(cell, 'aria-busy', null);
	}
	function templateIdOf(cell) {
		const templateId = Number(cell.dataset.templateId);
		return Number.isInteger(templateId) ? templateId : 0;
	}

	const ACTION_NAME$1 = 'getTemplatesActivity';
	const GRID_UPDATED_EVENT$2 = 'Grid::updated';
	const ACTIVITY_TEST_ID = 'bizproc-template-processes-activity';
	const STATE_TEST_ID = 'bizproc-template-processes-state';
	const FORGOTTEN_TEST_ID = 'bizproc-template-processes-forgotten';

	/** The cells of the three columns the server drew in their loading state and nobody has filled yet. */
	const LOADING_CELL_SELECTOR = [ACTIVITY_TEST_ID, STATE_TEST_ID, FORGOTTEN_TEST_ID].map(testId => `[data-testid="${testId}"][aria-busy="true"]`).join(', ');

	/** What a number becomes when nobody counted it: the cell does not make a zero up. */
	const NO_NUMBER = '—';

	/** The counts are whole, and BX.util.number_format falls back to two decimals and a dot for the groups. */
	const DECIMALS = 0;
	const DECIMAL_SEPARATOR = '.';
	class ActivityColumn {
		#componentName;
		#gridId;
		#thousandsSeparator;
		#requestNumber = 0;
		#onForgottenOpen;
		constructor(options) {
			this.#componentName = options.componentName;
			this.#gridId = options.gridId;
			// an empty string is a legal separator of a culture, so the type is checked instead of truthiness
			this.#thousandsSeparator = main_core.Type.isString(options.thousandsSeparator) ? options.thousandsSeparator : '';
			this.#onForgottenOpen = main_core.Type.isFunction(options.onForgottenOpen) ? options.onForgottenOpen : null;
		}

		/**
		 * The ajax reload of the grid replaces the rows and does not run the script of the template again, so
		 * the new cells are asked for here. Grid::updated is global: the id of the grid is checked. The grid
		 * fires it the legacy way, and other modules re-emit it through EventEmitter, so both payloads are read.
		 */
		subscribe() {
			main_core.Event.EventEmitter.subscribe(GRID_UPDATED_EVENT$2, event => {
				const payload = event.getCompatData() ?? event.getData();
				const grid = main_core.Type.isArray(payload) ? payload[0] : payload;
				if (grid?.getId?.() === this.#gridId) {
					this.load();
				}
			});
		}

		/**
		 * One request for the whole rendering, whatever the number of its rows and of the columns shown: the
		 * activity, the state and the forgotten processes share it. Only the answer of the latest request is
		 * laid out: an earlier one belongs to rows that may have left the page already.
		 */
		load() {
			return this.#requestLoadingCells().then(() => {});
		}

		/**
		 * Asks again for the state and the forgotten processes of one template, after a bulk action changed
		 * them: its two cells go back to their loading state and are filled by the request load() sends. The
		 * answer is fresh when no later request has gone since; then the new number of the forgotten processes
		 * is given back, or null when the cell has no number to open.
		 */
		reloadTemplate(templateId) {
			const cells = [STATE_TEST_ID, FORGOTTEN_TEST_ID].map(testId => this.#cellOf(testId, templateId)).filter(cell => main_core.Type.isDomNode(cell));
			if (cells.length === 0) {
				return Promise.resolve({
					fresh: false,
					anchor: null
				});
			}
			cells.forEach(cell => this.#unsettle(cell));
			return this.#requestLoadingCells().then(fresh => {
				const anchor = fresh ? this.#cellOf(FORGOTTEN_TEST_ID, templateId)?.querySelector('[data-role="open-forgotten"]') : null;
				return {
					fresh,
					anchor: anchor ?? null
				};
			});
		}

		/** Resolves whether the answer was laid out, that is whether no later request had gone by then. */
		#requestLoadingCells() {
			this.#requestNumber++;
			const requestNumber = this.#requestNumber;
			const cells = [...document.querySelectorAll(LOADING_CELL_SELECTOR)];
			const templateIds = this.#collectTemplateIds(cells);
			if (templateIds.length === 0) {
				return Promise.resolve(true);
			}
			return BX.ajax.runComponentAction(this.#componentName, ACTION_NAME$1, {
				mode: 'class',
				data: {
					templateIds
				}
			}).then(response => this.#readItems(response?.data)).catch(() => new Map()).then(items => {
				if (requestNumber !== this.#requestNumber) {
					return false;
				}
				cells.forEach(cell => this.#fillCell(cell, items.get(this.#templateIdOf(cell)) ?? null));
				return true;
			});
		}
		#cellOf(testId, templateId) {
			return document.querySelector(`[data-testid="${testId}"][data-template-id="${Number(templateId)}"]`);
		}

		/**
		 * Gives the cell back the loading state the server draws: busy, with a skeleton in its value slot.
		 * Cleaning the slot takes the old number out, so the list cannot stay bound to it.
		 */
		#unsettle(cell) {
			const block = cell.dataset.testid;
			const slot = cell.querySelector('[data-role="value"]') ?? cell;
			main_core.Dom.clean(slot);
			main_core.Dom.append(main_core.Tag.render`<span class="${block}__skeleton" aria-hidden="true"></span>`, slot);
			main_core.Dom.attr(cell, 'aria-busy', 'true');
		}
		#collectTemplateIds(cells) {
			const templateIds = cells.map(cell => this.#templateIdOf(cell)).filter(id => id > 0);
			return [...new Set(templateIds)];
		}
		#templateIdOf(cell) {
			const templateId = Number(cell.dataset.templateId);
			return Number.isInteger(templateId) ? templateId : 0;
		}

		/** An answer of another shape is read as an answer about no template at all. */
		#readItems(data) {
			const items = new Map();
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isArray(data.items)) {
				return items;
			}
			data.items.forEach(item => {
				if (main_core.Type.isPlainObject(item) && main_core.Type.isNumber(item.templateId)) {
					items.set(item.templateId, item);
				}
			});
			return items;
		}
		#fillCell(cell, item) {
			switch (cell.dataset.testid) {
				case STATE_TEST_ID:
					fillStateCell(cell, item?.state ?? null);
					break;
				case FORGOTTEN_TEST_ID:
					fillForgottenCell(cell, main_core.Type.isNumber(item?.forgotten) ? item.forgotten : null, {
						format: value => this.#formatNumber(value),
						onOpen: this.#onForgottenOpen
					});
					break;
				default:
					this.#fill(cell, item);
			}
		}

		/** Writing a line takes the skeleton of the loading state out with it. */
		#fill(cell, item) {
			const running = main_core.Type.isNumber(item?.running) ? this.#formatNumber(item.running) : NO_NUMBER;
			this.#setLine(cell, 'running', main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_RUNNING', {
				'#COUNT#': running
			}));
			this.#setLine(cell, 'started', this.#describeStarts(item?.started));
			main_core.Dom.attr(cell, 'aria-busy', null);
		}

		/** A missing number of the starts means an uncovered window or a failed read - both are "unavailable". */
		#describeStarts(started) {
			if (!main_core.Type.isNumber(started)) {
				return main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_UNAVAILABLE');
			}
			if (started === 0) {
				return main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_NO_STARTS');
			}
			const starts = main_core.Loc.getMessagePlural('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_STARTS', started, {
				'#COUNT#': this.#formatNumber(started)
			});
			return main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_STARTED', {
				'#VALUE#': starts
			});
		}

		/** A portal running thousands of processes reads its numbers grouped the way its culture groups them. */
		#formatNumber(value) {
			return BX.util.number_format(value, DECIMALS, DECIMAL_SEPARATOR, this.#thousandsSeparator);
		}
		#setLine(cell, role, text) {
			const line = cell.querySelector(`[data-role="${role}"]`);
			if (main_core.Type.isDomNode(line)) {
				line.textContent = text;
			}
		}
	}

	// The employee picker is loaded only when an employee is to be picked: the list does not need it otherwise.
	const EMPLOYEE_PICKER_EXTENSION = 'ui.entity-selector';
	/** Asks to stop the given number of processes; a refusal, the cross and Esc answer false. */
	function confirmStop(count) {
		return askToConfirm(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM_TITLE'), main_core.Loc.getMessagePlural('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM', count, {
			'#COUNT#': String(count)
		}), main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM_BUTTON'));
	}

	/** Asks to hand the tasks of the given number of processes over to the employee. */
	function confirmDelegate(count, employeeName) {
		// the message box writes its message as markup
		return askToConfirm(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE_CONFIRM_TITLE'), main_core.Loc.getMessagePlural('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE_CONFIRM', count, {
			'#COUNT#': String(count),
			'#NAME#': main_core.Text.encode(employeeName)
		}), main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE'));
	}

	/**
	 * Lets one employee of the intranet be picked; a picker closed without a choice answers null.
	 * The picker is loaded first, and a failed load rejects, so the caller gives its panel back.
	 */
	function pickEmployee(anchor) {
		return main_core.Runtime.loadExtension(EMPLOYEE_PICKER_EXTENSION).then(({
			Dialog
		}) => showEmployeePicker(Dialog, anchor));
	}
	function showEmployeePicker(Dialog, anchor) {
		return new Promise(resolve => {
			let settled = false;
			const settle = employee => {
				if (!settled) {
					settled = true;
					resolve(employee);
				}
			};
			const dialog = new Dialog({
				targetNode: anchor,
				multiple: false,
				// the search field takes the focus, so a typed space goes into it instead of picking the highlighted one
				enableSearch: true,
				entities: [{
					id: 'user',
					options: {
						intranetUsersOnly: true,
						emailUsers: false,
						inviteEmployeeLink: false,
						inviteGuestLink: false
					}
				}],
				events: {
					'Item:onSelect': event => {
						const {
							item
						} = event.getData();
						settle({
							id: Number(item.getId()),
							name: String(item.getTitle())
						});
					},
					// the picker of a single choice hides right after the choice, so the hide comes after it
					onHide: () => {
						settle(null);
						dialog.destroy();
					}
				}
			});
			dialog.show();
		});
	}

	/** Tells the most processes one action takes; resolves when the message is closed. */
	function showLimit(limit) {
		const {
			MessageBox,
			MessageBoxButtons
		} = main_core.Reflection.getClass('BX.UI.Dialogs');
		return new Promise(resolve => {
			const messageBox = new MessageBox({
				message: main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_LIMIT', {
					'#LIMIT#': String(limit)
				}),
				buttons: MessageBoxButtons.OK,
				useAirDesign: true,
				popupOptions: {
					closeByEsc: true,
					events: {
						onClose: () => resolve()
					}
				}
			});
			messageBox.show();
		});
	}

	/**
	 * The confirmation of MessageBox.confirm, built by hand for the options it does not take: Esc closes it,
	 * and every way of closing it settles the answer.
	 */
	function askToConfirm(title, message, okCaption) {
		const {
			MessageBox,
			MessageBoxButtons
		} = main_core.Reflection.getClass('BX.UI.Dialogs');
		return new Promise(resolve => {
			let confirmed = false;
			const messageBox = new MessageBox({
				message,
				title,
				okCaption,
				buttons: MessageBoxButtons.OK_CANCEL,
				useAirDesign: true,
				onOk: () => {
					confirmed = true;
					return true;
				},
				popupOptions: {
					closeByEsc: true,
					events: {
						onClose: () => resolve(confirmed)
					}
				}
			});
			messageBox.show();
		});
	}

	const START_ACTION_NAME = 'startForgottenBulkAction';
	const RESULT_ACTION_NAME = 'getForgottenBulkActionResult';
	const DEFAULT_POLL_INTERVAL = 2000;
	const DEFAULT_POLL_TIMEOUT = 600_000;

	/** The code the transport of main.core puts on a request that has not reached an answer of the action. */
	const TRANSPORT_ERROR_CODE = 'NETWORK_ERROR';

	/** NETWORK - no answer of the action or an answer of another shape; TIMEOUT - no result in time. */

	/**
	 * Starts a bulk action over the forgotten processes of a template with one request and asks for its result
	 * until the action is done. A question is asked only after the previous one has been answered.
	 */
	class ForgottenBulkService {
		#componentName;
		#pollInterval;
		#pollTimeout;
		#timers = new Set();
		// a wait belongs to the generation it was started in; stop() moves the generation on
		#generation = 0;
		constructor(options) {
			this.#componentName = options.componentName;
			this.#pollInterval = main_core.Type.isNumber(options.pollInterval) ? options.pollInterval : DEFAULT_POLL_INTERVAL;
			this.#pollTimeout = main_core.Type.isNumber(options.pollTimeout) ? options.pollTimeout : DEFAULT_POLL_TIMEOUT;
		}

		/** Resolves the id of the job of the action; rejects with a BulkError. */
		start(request) {
			const data = {
				templateId: request.templateId,
				workflowIds: [...request.workflowIds],
				operation: request.operation
			};
			if (main_core.Type.isNumber(request.toUserId)) {
				data.toUserId = request.toUserId;
			}
			return this.#run(START_ACTION_NAME, data).then(answer => {
				const jobId = Number(answer?.jobId);
				if (!Number.isInteger(jobId) || jobId <= 0) {
					throw networkError();
				}
				return jobId;
			});
		}

		/** Resolves the numbers of the done action; rejects with a BulkError. */
		waitResult(jobId) {
			const generation = this.#generation;
			return new Promise((resolve, reject) => {
				let settled = false;
				let nextQuestion = null;
				const isOver = () => settled || generation !== this.#generation;
				const finish = (handler, value) => {
					if (isOver()) {
						return;
					}
					settled = true;
					this.#clearTimer(deadline);
					this.#clearTimer(nextQuestion);
					handler(value);
				};
				const ask = () => {
					nextQuestion = null;
					if (isOver()) {
						return;
					}
					this.#run(RESULT_ACTION_NAME, {
						jobId
					}).then(answer => {
						if (isOver()) {
							return;
						}
						const outcome = readOutcome(answer);
						if (outcome === null) {
							nextQuestion = this.#setTimer(ask, this.#pollInterval);
						} else {
							finish(resolve, outcome);
						}
					}).catch(error => finish(reject, error));
				};
				const deadline = this.#setTimer(() => finish(reject, {
					code: 'TIMEOUT',
					message: ''
				}), this.#pollTimeout);
				nextQuestion = this.#setTimer(ask, this.#pollInterval);
			});
		}

		/** Ends every wait without calling its handlers. */
		stop() {
			this.#generation++;
			this.#timers.forEach(timer => clearTimeout(timer));
			this.#timers.clear();
		}

		/** Resolves the data of the answer; rejects with a BulkError. */
		#run(actionName, data) {
			return BX.ajax.runComponentAction(this.#componentName, actionName, {
				mode: 'class',
				data
			}).then(response => response?.data, response => {
				throw readError(response);
			});
		}
		#setTimer(callback, delay) {
			const timer = setTimeout(() => {
				this.#timers.delete(timer);
				callback();
			}, delay);
			this.#timers.add(timer);
			return timer;
		}
		#clearTimer(timer) {
			if (timer !== null && timer !== undefined) {
				clearTimeout(timer);
				this.#timers.delete(timer);
			}
		}
	}
	function networkError() {
		return {
			code: 'NETWORK',
			message: ''
		};
	}

	/** The first error of an answer of the action; a failed request or a foreign answer is a network error. */
	function readError(response) {
		const error = main_core.Type.isPlainObject(response) && main_core.Type.isArray(response.errors) ? response.errors[0] : null;
		if (!main_core.Type.isPlainObject(error) || !main_core.Type.isStringFilled(error.message) || error.code === TRANSPORT_ERROR_CODE) {
			return networkError();
		}
		return {
			code: main_core.Type.isString(error.code) || main_core.Type.isNumber(error.code) ? String(error.code) : '',
			message: error.message
		};
	}

	/** The numbers of a done action, null for one still running; an answer of another shape is an error. */
	function readOutcome(answer) {
		if (!main_core.Type.isPlainObject(answer)) {
			throw networkError();
		}
		if (answer.status === 'running') {
			return null;
		}
		const total = Number(answer.total);
		const processed = Number(answer.processed);
		const failed = Number(answer.failed);
		if (answer.status !== 'done' || ![total, processed, failed].every(value => Number.isInteger(value))) {
			throw networkError();
		}
		return {
			total,
			processed,
			failed
		};
	}

	/**
	 * The checks of the rows loaded into the list of the forgotten processes. The rows are kept in the order
	 * of loading; a row loaded again is not added twice. Only a loaded row may be checked. Every change is told
	 * to the listeners, which redraw the checks from the model.
	 */
	class ForgottenSelection {
		#rows = [];
		#loaded = new Set();
		#checked = new Set();
		#listeners = new Set();

		/** New rows come unchecked; the checks of the rows loaded before stay as they are. */
		addRows(workflowIds) {
			workflowIds.forEach(workflowId => {
				if (!this.#loaded.has(workflowId)) {
					this.#loaded.add(workflowId);
					this.#rows.push(workflowId);
				}
			});
			this.#notify();
		}
		clear() {
			this.#rows = [];
			this.#loaded.clear();
			this.#checked.clear();
			this.#notify();
		}
		toggle(workflowId, checked) {
			if (checked && this.#loaded.has(workflowId)) {
				this.#checked.add(workflowId);
			} else {
				this.#checked.delete(workflowId);
			}
			this.#notify();
		}
		setAll(checked) {
			this.#checked = checked ? new Set(this.#rows) : new Set();
			this.#notify();
		}
		has(workflowId) {
			return this.#checked.has(workflowId);
		}
		getCount() {
			return this.#checked.size;
		}

		/** The checked rows in the order of loading. */
		getIds() {
			return this.#rows.filter(workflowId => this.#checked.has(workflowId));
		}
		getAllState() {
			if (this.#checked.size === 0) {
				return 'none';
			}
			return this.#checked.size === this.#rows.length ? 'all' : 'some';
		}

		/** Checks the given rows that are loaded and skips the rest: the checks kept over a reload of the list. */
		checkLoaded(workflowIds) {
			workflowIds.forEach(workflowId => {
				if (this.#loaded.has(workflowId)) {
					this.#checked.add(workflowId);
				}
			});
			this.#notify();
		}

		/** Answers the function that takes the listener off. */
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		#notify() {
			this.#listeners.forEach(listener => listener());
		}
	}

	const ACTION_NAME = 'getTemplateForgottenWorkflows';
	const GRID_UPDATED_EVENT$1 = 'Grid::updated';
	const BLOCK = 'bizproc-template-processes-forgotten-list';

	/** The cell of the column of the forgotten processes, drawn by the template. */
	const FORGOTTEN_CELL_TEST_ID = 'bizproc-template-processes-forgotten';

	/** The errors that come with no text of the server: the outcome of the action is unknown. */
	const UNKNOWN_OUTCOME_CODES = new Set(['NETWORK', 'TIMEOUT']);

	/** What a name becomes when nobody started the process or the name is unknown. */
	const NO_NAME = '—';

	/** The executors named in a row; the rest are told by their number. */
	const SHOWN_EXECUTORS = 3;
	const POPUP_WIDTH = 400;
	const POPUP_MAX_HEIGHT = 440;

	/** The rows the skeleton of the first page draws while it is loading. */
	const SKELETON_ROWS = 3;

	/** The current task of a process and the user whose card of it opens. */

	/** Whether the user may run the bulk actions over the list and how many processes one action takes. */

	let instanceCount = 0;

	/**
	 * The list of the forgotten processes of one template, page by page, in a popup bound to the number of
	 * the cell. One list is open at a time: opening another one closes the previous.
	 */
	class ForgottenList {
		#componentName;
		#gridId;
		#openWorkflow;
		#openTask;
		#onBulkDone;
		#bulkService;
		#titleId;
		#selectAllLabelId;
		#popup = null;
		#anchor = null;
		#templateId = 0;
		#layout = null;
		#shownWorkflowIds = new Set();
		#requestNumber = 0;
		#loading = false;
		#selection = new ForgottenSelection();
		#bulk = null;
		#panel = null;
		#rowChecks = new Map();
		#keepChecked = [];
		// a dialog of a bulk action is open or the action is running: the controls of the panel are locked
		#busy = false;
		constructor(options) {
			this.#componentName = options.componentName;
			this.#gridId = options.gridId;
			this.#openWorkflow = main_core.Type.isFunction(options.openWorkflow) ? options.openWorkflow : () => {};
			this.#openTask = main_core.Type.isFunction(options.openTask) ? options.openTask : null;
			this.#onBulkDone = main_core.Type.isFunction(options.onBulkDone) ? options.onBulkDone : () => {};
			this.#bulkService = options.bulkService ?? new ForgottenBulkService({
				componentName: this.#componentName
			});
			instanceCount++;
			this.#titleId = `${BLOCK}-title-${instanceCount}`;
			this.#selectAllLabelId = `${BLOCK}-select-all-${instanceCount}`;
			this.#selection.subscribe(() => this.#redrawSelection());

			// The redrawing of the grid removes the number the list is bound to, so the list goes with it.
			// Grid::updated is global: the id of the grid is checked, and both payloads of it are read.
			main_core.Event.EventEmitter.subscribe(GRID_UPDATED_EVENT$1, event => {
				const payload = event.getCompatData() ?? event.getData();
				const grid = main_core.Type.isArray(payload) ? payload[0] : payload;
				if (grid?.getId?.() === this.#gridId) {
					this.close();
				}
			});
		}
		open(anchor, templateId) {
			this.close();
			this.#anchor = anchor;
			this.#templateId = templateId;
			this.#layout = this.#renderLayout();
			this.#shownWorkflowIds = new Set();
			this.#resetBulk();
			const {
				Popup
			} = main_core.Reflection.getClass('BX.Main');
			const popup = new Popup({
				bindElement: anchor,
				content: this.#layout.root,
				width: POPUP_WIDTH,
				maxHeight: POPUP_MAX_HEIGHT,
				autoHide: true,
				closeByEsc: true,
				cacheable: false,
				ariaLabelledBy: this.#titleId,
				events: {
					onClose: () => this.#handleClose(popup)
				}
			});
			this.#popup = popup;
			popup.show();
			this.#layout.title.focus();
			this.#showSkeleton();
			this.#loadPage(1);
		}
		close() {
			const popup = this.#popup;
			if (!popup) {
				return;
			}
			popup.close();
			// a popup that was not shown closes silently, so the list does not wait for its event
			this.#handleClose(popup);
		}

		/**
		 * Reads the open list again from its first page. The rows and their checks go, the panel of the bulk
		 * actions and its status stay, and the focus is left where it is. The given processes found on the new
		 * first page come checked.
		 */
		reload(options = {}) {
			const layout = this.#layout;
			if (!this.#popup || !layout) {
				return;
			}
			this.#keepChecked = main_core.Type.isArray(options.keepChecked) ? [...options.keepChecked] : [];
			this.#rowChecks.clear();
			this.#selection.clear();
			this.#shownWorkflowIds = new Set();
			main_core.Dom.clean(layout.rows);
			main_core.Dom.clean(layout.footer);
			this.#showSkeleton();
			this.#loadPage(1);
		}

		/**
		 * Moves the open list of the template to the new number of its cell. With no number - no forgotten
		 * processes are left - the list closes, and the focus it held goes to the cell. The list of another
		 * template and a closed list are left alone.
		 */
		rebind(templateId, anchor) {
			const popup = this.#popup;
			if (!popup || this.#templateId !== templateId) {
				return;
			}
			if (anchor) {
				popup.setBindElement(anchor);
				popup.adjustPosition();
				this.#anchor = anchor;
				return;
			}
			const focusWasInside = this.#isFocusInside(this.#layout?.root);

			// the number the list was bound to is gone, so the focus does not go back to it
			this.#anchor = null;
			this.close();
			const cell = document.querySelector(`[data-testid="${FORGOTTEN_CELL_TEST_ID}"][data-template-id="${Number(templateId)}"]`);
			if (focusWasInside && cell) {
				main_core.Dom.attr(cell, 'tabindex', '-1');
				cell.focus();
			}
		}
		#handleClose(popup) {
			if (this.#popup !== popup) {
				return;
			}
			const anchor = this.#anchor;
			const container = this.#layout?.root;
			const focusWasInside = this.#isFocusInside(container);
			this.#popup = null;
			this.#anchor = null;
			this.#layout = null;
			this.#loading = false;
			this.#resetBulk();
			// an answer still on its way belongs to the list that has just gone
			this.#requestNumber++;

			// The focus goes back to the number, unless it has already left for another control of the page.
			if (focusWasInside && anchor?.isConnected) {
				anchor.focus();
			}
		}
		#isFocusInside(container) {
			const active = document.activeElement;
			return !active || active === document.body || Boolean(container?.contains(active));
		}
		#loadPage(page) {
			this.#requestNumber++;
			const requestNumber = this.#requestNumber;
			this.#loading = true;
			return BX.ajax.runComponentAction(this.#componentName, ACTION_NAME, {
				mode: 'class',
				data: {
					templateId: this.#templateId,
					page
				}
			}).then(response => this.#readPage(response?.data), () => null).then(result => {
				if (requestNumber !== this.#requestNumber || !this.#layout) {
					return;
				}
				this.#loading = false;
				if (result === null) {
					this.#showError(page);
				} else {
					this.#showPage(page, result);
				}
			});
		}

		/** An answer of another shape is read as a failed page. */
		#readPage(data) {
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isArray(data.items)) {
				return null;
			}
			return {
				items: data.items.filter(item => main_core.Type.isPlainObject(item) && main_core.Type.isStringFilled(item.workflowId)),
				hasNextPage: data.hasNextPage === true,
				bulk: main_core.Type.isPlainObject(data.bulk) ? data.bulk : null
			};
		}
		#renderLayout() {
			const layout = main_core.Tag.render`
			<div class="${BLOCK}" data-testid="${BLOCK}">
				<div ref="title" class="${BLOCK}__title" id="${this.#titleId}" tabindex="-1"></div>
				<div ref="panel" class="${BLOCK}__panel-slot"></div>
				<div ref="rows" class="${BLOCK}__rows" role="list"></div>
				<div ref="status" class="${BLOCK}__status"></div>
				<div ref="footer" class="${BLOCK}__footer"></div>
			</div>
		`;
			layout.title.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_TITLE');
			return layout;
		}
		#showSkeleton() {
			const {
				Line
			} = main_core.Reflection.getClass('BX.UI.System');
			const skeleton = main_core.Tag.render`<div class="${BLOCK}__skeleton" aria-hidden="true"></div>`;
			for (let i = 0; i < SKELETON_ROWS; i++) {
				main_core.Dom.append(Line(0, 14, 4), skeleton);
				main_core.Dom.append(Line(0, 12, 4), skeleton);
			}
			main_core.Dom.clean(this.#layout.status);
			main_core.Dom.append(skeleton, this.#layout.status);
			main_core.Dom.attr(this.#layout.root, 'aria-busy', 'true');
		}
		#showPage(page, result) {
			const layout = this.#layout;
			main_core.Dom.clean(layout.status);
			main_core.Dom.clean(layout.footer);
			main_core.Dom.attr(layout.root, 'aria-busy', null);
			if (page === 1) {
				this.#applyBulk(result.bulk);
			}

			// The pages are cut by an offset: a process that leaves the list between two pages shifts the next
			// page back, and a row already shown comes again. A page left with no rows is a page with no new rows.
			const newItems = result.items.filter(item => !this.#shownWorkflowIds.has(item.workflowId));
			newItems.forEach(item => this.#shownWorkflowIds.add(item.workflowId));
			const rows = newItems.map(item => this.#renderRow(item));
			rows.forEach(row => main_core.Dom.append(row.item, layout.rows));
			if (this.#panel) {
				this.#selection.addRows(newItems.map(item => item.workflowId));
				if (page === 1) {
					this.#selection.checkLoaded(this.#keepChecked);
				}
			}
			if (page === 1) {
				this.#keepChecked = [];
			}
			const showMore = result.hasNextPage ? this.#renderShowMore(page + 1) : null;
			if (showMore) {
				main_core.Dom.append(showMore, layout.footer);
			}
			this.#moveFocusAfter(page, rows.map(row => row.row), showMore);
		}

		/**
		 * The first page takes the focus from the title, unless it has been moved elsewhere in the meantime.
		 * A next page hands it to its first row: the button that asked for it is gone or no longer next to it.
		 * A next page with no rows leaves it on the button, and when the button is gone as well, on the last row
		 * shown - the place in the list the reader has got to - or on the title of a list with no rows.
		 */
		#moveFocusAfter(page, newRows, showMore) {
			if (page === 1) {
				if (newRows.length > 0 && document.activeElement === this.#layout.title) {
					newRows[0].focus();
				}
				return;
			}
			if (newRows.length > 0) {
				newRows[0].focus();
			} else if (showMore) {
				showMore.focus();
			} else {
				(this.#layout.rows.lastElementChild?.querySelector(`.${BLOCK}__row`) ?? this.#layout.title).focus();
			}
		}
		#renderRow(item) {
			const {
				root,
				row,
				startedBy,
				executors,
				waiting
			} = main_core.Tag.render`
			<div class="${BLOCK}__item" role="listitem">
				<div ref="row" class="${BLOCK}__row">
					<div ref="startedBy" class="${BLOCK}__started-by"></div>
					<div ref="executors" class="${BLOCK}__executors"></div>
					<div ref="waiting" class="${BLOCK}__waiting"></div>
				</div>
			</div>
		`;
			startedBy.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_STARTED_BY', {
				'#NAME#': this.#nameOf(item.startedBy)
			});
			executors.textContent = this.#describeExecutors(item.executors);
			waiting.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_WAITING', {
				'#DURATION#': main_core.Type.isString(item.waitingTime) ? item.waitingTime : NO_NAME
			});
			if (item.canManage === true) {
				this.#makeOpenable(row, item);
			} else {
				// not a control: the focus may only be put here by the list itself
				main_core.Dom.attr(row, 'tabindex', '-1');
			}
			if (this.#panel) {
				// beside the button of the row, not inside it: a check does not open the card
				main_core.Dom.prepend(this.#renderRowCheck(item), root);
				main_core.Dom.addClass(root, `${BLOCK}__item--selectable`);
			}
			return {
				item: root,
				row
			};
		}
		#makeOpenable(row, item) {
			main_core.Dom.attr(row, {
				role: 'button',
				tabindex: '0',
				'data-role': 'open-workflow'
			});
			main_core.Dom.addClass(row, `${BLOCK}__row--openable`);
			const {
				workflowId
			} = item;
			const task = this.#taskOf(item);
			const open = () => {
				if (task && this.#openTask) {
					this.#openTask(task.id, task.userId);
				} else {
					this.#openWorkflow(workflowId);
				}
				this.close();
			};
			main_core.Event.bind(row, 'click', open);
			main_core.Event.bind(row, 'keydown', event => {
				if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
					event.preventDefault();
					open();
				}
			});
		}

		/** A task of another shape is read as no task: the row opens the card of its process. */
		#taskOf(item) {
			const task = item.task;
			if (!main_core.Type.isPlainObject(task) || !this.#isPositiveInteger(task.id) || !this.#isPositiveInteger(task.userId)) {
				return null;
			}
			return {
				id: task.id,
				userId: task.userId
			};
		}
		#isPositiveInteger(value) {
			return Number.isInteger(value) && value > 0;
		}
		#nameOf(person) {
			return main_core.Type.isStringFilled(person?.name) ? person.name : NO_NAME;
		}
		#describeExecutors(executors) {
			if (!main_core.Type.isArrayFilled(executors)) {
				return main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_NO_EXECUTOR');
			}
			const names = executors.slice(0, SHOWN_EXECUTORS).map(person => this.#nameOf(person)).join(', ');
			const rest = executors.length - SHOWN_EXECUTORS;
			if (rest <= 0) {
				return names;
			}
			const more = main_core.Loc.getMessagePlural('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_MORE_EXECUTORS', rest, {
				'#COUNT#': String(rest)
			});
			return `${names} ${more}`;
		}
		#renderRowCheck(item) {
			const {
				Checkbox
			} = main_core.Reflection.getClass('BX.UI.System.Checkbox');
			const {
				workflowId,
				startedBy,
				waitingTime
			} = item;
			const checkbox = new Checkbox({
				checked: this.#selection.has(workflowId),
				disabled: this.#busy,
				attributes: {
					'data-role': 'select-row',
					'aria-label': main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_SELECT_ROW_ARIA', {
						'#NAME#': this.#nameOf(startedBy),
						'#DURATION#': main_core.Type.isString(waitingTime) ? waitingTime : NO_NAME
					})
				},
				onChange: ({
					checked
				}) => this.#selection.toggle(workflowId, checked)
			});
			this.#rowChecks.set(workflowId, checkbox);
			const wrapper = main_core.Tag.render`<div class="${BLOCK}__select"></div>`;
			main_core.Dom.append(checkbox.render(), wrapper);
			return wrapper;
		}

		/**
		 * The field bulk of the first page decides on the panel: it is drawn once for the open list and stays
		 * over its reloads, and it goes, with the checks of the rows, when a reload forbids the bulk actions.
		 */
		#applyBulk(bulk) {
			if (bulk?.allowed === true) {
				const limit = Number(bulk.limit);
				this.#bulk = {
					allowed: true,
					limit: Number.isInteger(limit) && limit > 0 ? limit : 0
				};
				if (!this.#panel) {
					this.#panel = this.#renderPanel();
					main_core.Dom.append(this.#panel.root, this.#layout.panel);
					this.#redrawSelection();
				}
				return;
			}
			this.#bulk = null;
			if (this.#panel) {
				const focusWasInPanel = this.#panel.root.contains(document.activeElement);
				main_core.Dom.remove(this.#panel.root);
				this.#panel = null;
				this.#rowChecks.clear();
				this.#selection.clear();
				if (focusWasInPanel) {
					this.#layout.title.focus();
				}
			}
		}
		#renderPanel() {
			const {
				Checkbox
			} = main_core.Reflection.getClass('BX.UI.System.Checkbox');
			const selectAll = new Checkbox({
				attributes: {
					'data-role': 'select-all',
					'aria-labelledby': this.#selectAllLabelId
				},
				onChange: ({
					checked
				}) => this.#selection.setAll(checked)
			});
			const stop = this.#createButton(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP'), 'bulk-stop', () => this.#runBulk('stop'));
			const delegate = this.#createButton(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE'), 'bulk-delegate', () => this.#runBulk('delegate'));
			const {
				root,
				selectAllSlot,
				label,
				counter,
				actions,
				status
			} = main_core.Tag.render`
			<div class="${BLOCK}__panel" data-role="bulk-panel">
				<div class="${BLOCK}__select-all">
					<span ref="selectAllSlot"></span>
					<span ref="label" class="${BLOCK}__select-all-label" id="${this.#selectAllLabelId}"></span>
				</div>
				<div ref="counter" class="${BLOCK}__selected" aria-live="polite"></div>
				<div ref="actions" class="${BLOCK}__actions"></div>
				<div ref="status" class="${BLOCK}__bulk-status" data-role="bulk-status" role="status" tabindex="-1"></div>
			</div>
		`;
			label.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_SELECT_ALL');
			// the visible text is not a label element of the box, so it toggles the box itself
			main_core.Event.bind(label, 'click', () => {
				if (!this.#busy) {
					this.#selection.setAll(this.#selection.getAllState() !== 'all');
				}
			});
			main_core.Dom.append(selectAll.render(), selectAllSlot);
			main_core.Dom.append(stop.render(), actions);
			main_core.Dom.append(delegate.render(), actions);
			return {
				root,
				selectAll,
				counter,
				stop,
				delegate,
				status
			};
		}

		/** The checks, the box of all the rows, the counter and the buttons follow the model of the selection. */
		#redrawSelection() {
			const panel = this.#panel;
			if (!panel) {
				return;
			}
			this.#rowChecks.forEach((checkbox, workflowId) => {
				checkbox.setChecked(this.#selection.has(workflowId));
				checkbox.setDisabled(this.#busy);
			});
			const allState = this.#selection.getAllState();
			panel.selectAll.setChecked(allState === 'all');
			panel.selectAll.setIndeterminate(allState === 'some');
			panel.selectAll.setDisabled(this.#busy);
			const count = this.#selection.getCount();
			panel.counter.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_SELECTED', {
				'#COUNT#': String(count)
			});

			// the look of the disabled state without setDisabled(): that one drops the button out of the focus order
			const {
				ButtonState
			} = main_core.Reflection.getClass('BX.UI');
			const inactive = count === 0 || this.#busy;
			[panel.stop, panel.delegate].forEach(button => {
				button.setState(inactive ? ButtonState.DISABLED : null);
				button.setProps({
					'aria-disabled': inactive ? 'true' : null
				});
			});
		}
		#resetBulk() {
			this.#bulk = null;
			this.#panel = null;
			this.#rowChecks.clear();
			this.#keepChecked = [];
			this.#selection.clear();
		}

		/**
		 * The scenario of a button of the panel: the limit, the dialogs, one start and the wait for the outcome.
		 * While a dialog is open or the action is running, the list stays open and its panel is locked.
		 */
		async #runBulk(operation) {
			const panel = this.#panel;
			const popup = this.#popup;
			const count = this.#selection.getCount();
			if (this.#busy || !panel || !popup || count === 0) {
				return;
			}
			const templateId = this.#templateId;
			const limit = this.#bulk?.limit ?? 0;
			const button = operation === 'stop' ? panel.stop : panel.delegate;
			this.#setBusy(true, popup);
			let request = null;
			try {
				request = await this.#askForBulk(operation, count, limit, button.getContainer());
			} catch {
				request = null;
			}
			if (request === null) {
				this.#setBusy(false, popup);
				return;
			}
			panel.status.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_RUNNING');
			let outcome = null;
			let error = null;
			try {
				const jobId = await this.#bulkService.start({
					templateId,
					workflowIds: this.#selection.getIds(),
					...request
				});
				outcome = await this.#bulkService.waitResult(jobId);
			} catch (reason) {
				error = main_core.Type.isPlainObject(reason) ? reason : {
					code: 'NETWORK',
					message: ''
				};
			}
			this.#setBusy(false, popup);
			if (outcome) {
				this.#finishBulk(templateId, main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_RESULT', {
					'#PROCESSED#': String(outcome.processed),
					'#FAILED#': String(outcome.failed)
				}), false);
			} else {
				const message = UNKNOWN_OUTCOME_CODES.has(error.code) || !main_core.Type.isStringFilled(error.message) ? main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_ERROR') : error.message;
				this.#finishBulk(templateId, message, true);
			}
		}

		/** Resolves the operation and its employee, or null when the action is not to run. */
		async #askForBulk(operation, count, limit, button) {
			if (count > limit) {
				await showLimit(limit);
				return null;
			}
			if (operation === 'stop') {
				return (await confirmStop(count)) ? {
					operation
				} : null;
			}
			const employee = await pickEmployee(button);
			if (!employee || !(await confirmDelegate(count, employee.name))) {
				return null;
			}
			return {
				operation,
				toUserId: employee.id
			};
		}

		/**
		 * The outcome or the failure is told by a notification. The list still open for the template of the
		 * action tells it in its status, which takes the focus held in the list, and is read again from the first
		 * page: after a failure the checks stay on the processes still listed there.
		 */
		#finishBulk(templateId, message, failed) {
			const {
				Center
			} = main_core.Reflection.getClass('BX.UI.Notification');
			// the notification writes its content as markup
			Center.notify({
				content: main_core.Text.encode(message)
			});
			const panel = this.#panel;
			if (this.#popup && this.#templateId === templateId && panel) {
				const focusWasInside = this.#isFocusInside(this.#layout.root);
				const keepChecked = failed ? this.#selection.getIds() : [];
				panel.status.textContent = message;
				if (focusWasInside) {
					panel.status.focus();
				}
				this.reload({
					keepChecked
				});
			}
			this.#onBulkDone(templateId);
		}

		/** Locks the panel and keeps the given window open; the unlock gives the window back its closing. */
		#setBusy(busy, popup) {
			this.#busy = busy;
			if (busy || this.#popup === popup) {
				popup.setAutoHide(!busy);
				popup.setClosingByEsc(!busy);
			}
			this.#redrawSelection();
		}
		#renderShowMore(nextPage) {
			const button = this.#createButton(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_SHOW_MORE'), 'show-more', () => {
				if (this.#loading) {
					return;
				}
				this.#setWaiting(button);
				this.#loadPage(nextPage);
			});
			return button.render();
		}

		/**
		 * A failed first page leaves nothing to show but the error; a failed next page keeps the rows shown
		 * and puts the error under them. Either way the retry asks the same page again.
		 */
		#showError(page) {
			const layout = this.#layout;
			const {
				Alert,
				AlertDesign
			} = main_core.Reflection.getClass('BX.UI.System.Alert');
			const alert = new Alert({
				design: AlertDesign.tintedAlert,
				content: main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_ERROR')
			});
			const retry = this.#createButton(main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_RETRY'), 'retry', () => {
				if (this.#loading) {
					return;
				}
				if (page === 1) {
					// the skeleton takes the place of the retry, so the focus waits on the title for the rows
					this.#layout.title.focus();
					this.#showSkeleton();
				} else {
					this.#setWaiting(retry);
				}
				this.#loadPage(page);
			});
			const error = main_core.Tag.render`<div class="${BLOCK}__error" role="alert"></div>`;
			main_core.Dom.append(alert.render(), error);
			main_core.Dom.append(retry.render(), error);

			// the show more that asked for a next page goes, and the focus it held passes to the retry
			const focusWasInside = this.#isFocusInside(layout.root);
			main_core.Dom.clean(layout.footer);
			main_core.Dom.clean(layout.status);
			main_core.Dom.append(error, layout.status);
			main_core.Dom.attr(layout.root, 'aria-busy', null);
			if (page > 1 && focusWasInside) {
				retry.getContainer().focus();
			}
		}

		/**
		 * The waiting state without setWaiting(): that one disables the button, and a disabled button drops the
		 * focus while the page is loading. A second request is held off by the loading flag of the list instead.
		 */
		#setWaiting(button) {
			const {
				ButtonState
			} = main_core.Reflection.getClass('BX.UI');
			button.setState(ButtonState.WAITING);
			button.setProps({
				'aria-disabled': 'true'
			});
		}
		#createButton(text, role, onclick) {
			const {
				Button,
				AirButtonStyle,
				ButtonSize
			} = main_core.Reflection.getClass('BX.UI');
			return new Button({
				text,
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE_NO_ACCENT,
				size: ButtonSize.SMALL,
				noCaps: true,
				dataset: {
					role
				},
				onclick
			});
		}
	}

	const LIST_CLASS = 'bizproc-template-processes-start-points__popup-list';
	const LIST_TEST_ID = 'bizproc-template-processes-start-points-popup';
	const CONTROL_SELECTOR = ['a[href]', 'button', 'input', 'select', 'textarea', 'summary', 'iframe', '[contenteditable]:not([contenteditable="false"])', '[role="button"]', '[role="link"]', '[role="checkbox"]', '[role="radio"]', '[role="switch"]', '[role="tab"]', '[role="option"]', '[role="menuitem"]', '[role="menuitemcheckbox"]', '[role="menuitemradio"]', '[role="textbox"]', '[role="searchbox"]', '[role="combobox"]', '[role="slider"]', '[role="spinbutton"]', '[role="treeitem"]'].join(', ');

	// the controls of the grid whose clicks come into the cell or the row around them, not into the element itself
	const ROW_CONTROL_SELECTOR = [CONTROL_SELECTOR, '.main-grid-cell-checkbox', '.main-grid-row-action-button', '.main-grid-cell-content-action'].join(', ');
	const ROW_SELECTOR = '.main-grid-row-body';

	// the mark of the link and the list focused after a click of the mouse: the stylesheet draws no ring on them
	const POINTER_FOCUS_CLASS = '--pointer-focus';

	// the keys that do not take the user to the keyboard: Esc closes the popup, a bare modifier does nothing
	const KEEP_POINTER_FOCUS_KEYS = new Set(['Escape', 'Alt', 'AltGraph', 'CapsLock', 'Control', 'Meta', 'NumLock', 'ScrollLock', 'Shift']);
	/**
	 * An element out of the tab order that is no control, as an area of the page focusable by script only:
	 * a press on an empty place of it takes the focus there, so the focus counts as lost, like on the body.
	 */
	function isInertFocusTarget(node) {
		return node instanceof HTMLElement && node.tabIndex < 0 && !node.matches(CONTROL_SELECTOR);
	}
	function endsPointerFocus(event) {
		return !KEEP_POINTER_FOCUS_KEYS.has(event.key);
	}

	/**
	 * The link the focus went back to on the close of a popup opened by the mouse. It keeps no ring until the
	 * first key or until the focus leaves it; one link of the page is marked at most.
	 */
	let markedAnchor = null;
	function handleMarkedAnchorKeyDown(event) {
		if (endsPointerFocus(event)) {
			clearAnchorMark();
		}
	}
	function clearAnchorMark() {
		if (!markedAnchor) {
			return;
		}
		main_core.Dom.removeClass(markedAnchor, POINTER_FOCUS_CLASS);
		main_core.Event.unbind(markedAnchor, 'keydown', handleMarkedAnchorKeyDown);
		main_core.Event.unbind(markedAnchor, 'blur', clearAnchorMark);
		markedAnchor = null;
	}
	function markAnchor(anchor) {
		clearAnchorMark();
		markedAnchor = anchor;
		main_core.Dom.addClass(anchor, POINTER_FOCUS_CLASS);
		main_core.Event.bind(anchor, 'keydown', handleMarkedAnchorKeyDown);
		main_core.Event.bind(anchor, 'blur', clearAnchorMark);
	}

	/**
	 * The drop-down of the start points the server has hidden in a cell, bound to the link "show more".
	 * The items of the server go in as copies (their labels are already escaped there): no label is read or
	 * rebuilt as markup, and the cell keeps its own items as they are. The popup is not modal: Esc, a click
	 * outside, Tab and the focus leaving it close it.
	 */
	class StartPointsPopup {
		#anchor;
		#popup;
		#container;
		#list;
		#keepFocus = false;
		#closed = false;
		#onClosed;
		#gridRoot;
		#shield;
		#pointerFocus;
		constructor(anchor, points, options, onClosed) {
			this.#anchor = anchor;
			this.#onClosed = onClosed;
			this.#gridRoot = options.gridRoot ?? null;
			this.#shield = event => this.#shieldRow(event);
			this.#list = this.#renderList(points);
			this.#pointerFocus = options.openedByPointer === true;
			if (this.#pointerFocus) {
				main_core.Dom.addClass(this.#list, POINTER_FOCUS_CLASS);
			}
			const {
				Popup
			} = main_core.Reflection.getClass('BX.Main');
			this.#popup = new Popup({
				bindElement: anchor,
				content: this.#list,
				autoHide: true,
				// the own handler replaces the check of a click inside the popup, so the popup is left out here too;
				// the link is left out, since its click closes the popup by itself
				autoHideHandler: event => !anchor.contains(event.target) && !this.contains(event.target),
				closeByEsc: true,
				cacheable: false,
				// a drop-down closed by Tab: a trap would loop Tab inside and give the focus back on its own
				focusTrap: false,
				ariaLabelledBy: anchor.id,
				events: {
					onClose: () => this.#handleClose()
				}
			});
			this.#container = this.#popup.getPopupContainer();
			main_core.Event.bind(this.#container, 'keydown', event => this.#handleKeyDown(event));
			main_core.Event.bind(this.#container, 'focusout', event => this.#handleFocusOut(event));
		}
		getAnchor() {
			return this.#anchor;
		}
		contains(node) {
			return Boolean(node) && this.#container.contains(node);
		}
		show() {
			this.#popup.show();
			if (this.#gridRoot) {
				main_core.Event.bind(document, 'click', this.#shield, true);
			}
			main_core.Dom.attr(this.#anchor, 'aria-expanded', 'true');
			main_core.Dom.attr(this.#anchor, 'aria-controls', this.#container.id);
			this.#list.focus();
		}
		close() {
			this.#popup.close();
			// a popup that was not shown closes silently, so the state does not wait for its event
			this.#handleClose();
		}
		#renderList(points) {
			const list = document.createElement('ul');
			main_core.Dom.addClass(list, LIST_CLASS);
			list.dataset.testid = LIST_TEST_ID;
			main_core.Dom.attr(list, 'tabindex', '-1');
			points.forEach(point => {
				const copy = point.cloneNode(true);
				main_core.Dom.attr(copy, 'hidden', null);
				list.append(copy);
			});
			return list;
		}

		/**
		 * A click in a row of the own grid while the popup is open only closes the popup: the grid would take it
		 * as the selection of the row. The auto hide of the popup listens to the same document in the same phase,
		 * so it still gets the click whatever order the listeners were bound in; the default is kept. A click on
		 * a control of the row passes as usual.
		 */
		#shieldRow(event) {
			const target = event.target;
			const gridRoot = this.#gridRoot;
			if (!(target instanceof Element) || !gridRoot.isConnected || !gridRoot.contains(target)) {
				return;
			}
			const row = target.closest(ROW_SELECTOR);
			if (!row || !gridRoot.contains(row)) {
				return;
			}
			const control = target.closest(ROW_CONTROL_SELECTOR);
			if (!control || !row.contains(control)) {
				event.stopPropagation();
			}
		}
		#handleKeyDown(event) {
			if (this.#closed) {
				return;
			}

			// the ring shows up before the focus moves, so Tab takes it to the link already drawn
			if (this.#pointerFocus && endsPointerFocus(event)) {
				this.#pointerFocus = false;
				main_core.Dom.removeClass(this.#list, POINTER_FOCUS_CLASS);
			}
			if (event.key !== 'Tab') {
				return;
			}

			// the container lies at the end of the page, so Tab would take the focus off the grid
			event.preventDefault();
			this.close();
			this.#anchor.focus();
		}
		#handleFocusOut(event) {
			const target = event.relatedTarget;

			// an inert area keeps the popup open: the click that follows closes it by the auto hide
			if (!this.#closed && target && target !== this.#anchor && !this.contains(target) && !isInertFocusTarget(target)) {
				this.#keepFocus = true;
				this.close();
			}
		}
		#handleClose() {
			if (this.#closed) {
				return;
			}
			this.#closed = true;
			main_core.Event.unbind(document, 'click', this.#shield, true);
			this.#onClosed(this);
			const anchor = this.#anchor;
			main_core.Dom.attr(anchor, 'aria-expanded', 'false');
			main_core.Dom.attr(anchor, 'aria-controls', null);

			// The focus goes back to the link, unless it has already left for another control of the page.
			const active = document.activeElement;
			const focusIsLost = !active || active === document.body || active === anchor || this.contains(active) || isInertFocusTarget(active);
			if (!this.#keepFocus && focusIsLost && anchor.isConnected) {
				// the link loses the focus to the list on the open, so it is marked only now
				if (this.#pointerFocus) {
					markAnchor(anchor);
				}
				anchor.focus();
			}
		}
	}

	// one popup of the start points is open on the page at most
	let current = null;
	function openStartPointsPopup(anchor, points, options = {}) {
		closeStartPointsPopup();
		clearAnchorMark();
		const popup = new StartPointsPopup(anchor, points, options, closed => {
			if (current === closed) {
				current = null;
			}
		});
		current = popup;
		popup.show();
	}

	/**
	 * Closes the open popup and tells whether the focus was inside it before; false when no popup is open.
	 */
	function closeStartPointsPopup() {
		const popup = current;
		if (!popup) {
			return false;
		}
		const focusWasInside = popup.contains(document.activeElement);
		popup.close();
		return focusWasInside;
	}
	function getOpenStartPointsAnchor() {
		return current?.getAnchor() ?? null;
	}
	function isStartPointsPopupOpenFor(anchor) {
		return current !== null && current.getAnchor() === anchor;
	}

	const GRID_UPDATED_EVENT = 'Grid::updated';
	const CELL_SELECTOR = '[data-testid="bizproc-template-processes-start-points"]';
	const POINT_SELECTOR = 'li[data-role="point"]';
	const MORE_CLASS = 'bizproc-template-processes-start-points__more';
	const MORE_ID_PREFIX = 'bizproc-start-points-more-';
	const GRID_SELECTOR = '.main-grid';

	/**
	 * The server draws every start point of a template in the cell (its labels are already escaped) and hides
	 * the points beyond its limit itself, so the layout does not shift; the server is the only one that knows
	 * the limit. The client counts the hidden points and adds a link that shows them in a popup, while the cell
	 * stays folded. The labels are never read or rebuilt as markup: the popup gets copies of the items.
	 */
	function collapseStartPointsCell(cell) {
		if (!main_core.Type.isDomNode(cell) || cell.dataset.empty === 'Y' || cell.dataset.collapsed === 'Y') {
			return;
		}
		const list = cell.querySelector('ul');
		const points = main_core.Type.isDomNode(list) ? [...list.querySelectorAll(POINT_SELECTOR)] : [];
		const hiddenPoints = points.filter(point => point.hasAttribute('hidden'));
		if (hiddenPoints.length === 0) {
			return;
		}
		const suffix = main_core.Type.isStringFilled(cell.dataset.templateId) ? cell.dataset.templateId : main_core.Text.getRandom(8);
		const replacements = {
			'#COUNT#': hiddenPoints.length
		};
		const button = document.createElement('button');
		button.type = 'button';
		button.id = `${MORE_ID_PREFIX}${suffix}`;
		main_core.Dom.addClass(button, MORE_CLASS);
		button.dataset.role = 'more';
		button.textContent = main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_START_POINTS_MORE', replacements);
		main_core.Dom.attr(button, 'aria-label', main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_START_POINTS_MORE_ARIA', replacements));
		main_core.Dom.attr(button, 'aria-haspopup', 'dialog');
		main_core.Dom.attr(button, 'aria-expanded', 'false');
		main_core.Event.bind(button, 'click', event => {
			// the grid takes a click in a row as its selection
			event.stopPropagation();
			if (isStartPointsPopupOpenFor(button)) {
				closeStartPointsPopup();
			} else {
				// the popup keeps a click in a row of this grid from selecting the row while it is open
				// Enter and Space on the button and a click by script count no clicks: the focus rings stay then
				openStartPointsPopup(button, hiddenPoints, {
					gridRoot: button.closest(GRID_SELECTOR),
					openedByPointer: event.detail > 0
				});
			}
		});
		main_core.Dom.insertAfter(button, list);
		main_core.Dom.attr(cell, 'data-collapsed', 'Y');
	}
	class StartPointsColumn {
		#gridId;
		constructor(options) {
			this.#gridId = options.gridId;
		}

		/**
		 * The ajax reload of the grid replaces the rows and does not run the script of the template again.
		 * Grid::updated is global, so the id of the grid is checked; both payloads of the event are read.
		 */
		subscribe() {
			main_core.Event.EventEmitter.subscribe(GRID_UPDATED_EVENT, event => {
				const payload = event.getCompatData() ?? event.getData();
				const grid = main_core.Type.isArray(payload) ? payload[0] : payload;
				if (grid?.getId?.() === this.#gridId) {
					this.#handleGridUpdated();
				}
			});
		}

		/**
		 * The update of one row leaves the link of the open popup in place, and the popup stays. A reload that
		 * took the link away closes the popup, and the focus it held goes to the new link of the same template,
		 * or to its cell when the template has no link any more.
		 */
		#handleGridUpdated() {
			const anchor = getOpenStartPointsAnchor();
			let templateId = null;
			let focusWasInside = false;
			if (anchor && !anchor.isConnected) {
				// the removed row keeps its subtree, so the template is read off it
				templateId = anchor.closest('[data-template-id]')?.dataset.templateId ?? null;
				focusWasInside = closeStartPointsPopup();
			}
			this.collapseAll();
			if (!focusWasInside || !main_core.Type.isStringFilled(templateId)) {
				return;
			}
			const link = document.getElementById(`${MORE_ID_PREFIX}${templateId}`);
			if (link) {
				link.focus();
				return;
			}
			const cell = document.querySelector(`${CELL_SELECTOR}[data-template-id="${CSS.escape(templateId)}"]`);
			if (cell) {
				main_core.Dom.attr(cell, 'tabindex', '-1');
				cell.focus();
			}
		}
		collapseAll(root = document) {
			root.querySelectorAll(CELL_SELECTOR).forEach(cell => collapseStartPointsCell(cell));
		}
	}

	/** Opens the new editor on a template of the catalogue; the link names the catalogue as the entry point. */
	function openTemplateEditor(templateId) {
		window.open(`/bizprocdesigner/editor/?from=templates&ID=${encodeURIComponent(templateId)}`, '_blank');
	}

	/**
	 * Opens the journal of the template by the entry contract of bizproc: the session and the entry flag travel
	 * in the body of the request, never in the address, which would open a sampled journal to anyone it is
	 * passed to. The slider is loaded only on the click: the list does not need it otherwise.
	 */
	function openTemplateJournal(journalUrl, templateId, entryParam) {
		const url = `${journalUrl}?TEMPLATE_ID=${encodeURIComponent(templateId)}`;
		return main_core.Runtime.loadExtension('main.sidepanel').then(({
			SidePanel
		}) => {
			SidePanel.Instance.open(url, {
				requestMethod: 'post',
				requestParams: {
					sessid: main_core.Loc.getMessage('bitrix_sessid'),
					[entryParam]: 'Y'
				},
				cacheable: false
			});
		});
	}

	class TemplateProcesses {
		#componentName;
		#gridId;
		#journalUrl;
		#journalEntryParam;
		constructor(options) {
			this.#componentName = options.componentName;
			this.#gridId = options.gridId;
			this.#journalUrl = options.journalUrl;
			this.#journalEntryParam = options.journalEntryParam;
			const forgottenList = new ForgottenList({
				componentName: this.#componentName,
				gridId: this.#gridId,
				// a page without the router of the module opens nothing instead of failing on the click
				openWorkflow: workflowId => main_core.Reflection.getClass('BX.Bizproc.Router')?.openWorkflow(workflowId),
				openTask: (taskId, userId) => main_core.Reflection.getClass('BX.Bizproc.Router')?.openWorkflowTask(taskId, userId),
				// the list is moved to the new number of the template, or closed when none is left, only by a
				// fresh answer: a stale one means the grid has reloaded, and the reload closes the list itself
				onBulkDone: templateId => activityColumn.reloadTemplate(templateId).then(({
					fresh,
					anchor
				}) => {
					if (fresh) {
						forgottenList.rebind(templateId, anchor);
					}
				})
			});
			const activityColumn = new ActivityColumn({
				componentName: this.#componentName,
				gridId: this.#gridId,
				thousandsSeparator: options.numberThousandsSeparator,
				onForgottenOpen: (anchor, templateId) => forgottenList.open(anchor, templateId)
			});
			activityColumn.subscribe();
			activityColumn.load();

			// the cells are drawn only while the start points are on, so without them nothing is done
			const startPointsColumn = new StartPointsColumn({
				gridId: this.#gridId
			});
			startPointsColumn.subscribe();
			startPointsColumn.collapseAll();
		}
		#getSelectedTemplateIds() {
			const grid = this.#getGrid();
			if (main_core.Type.isNull(grid)) {
				return [];
			}
			const $templateIds = grid.getRows().getSelectedIds();
			if ($templateIds.length === 0) {
				return [];
			}
			return $templateIds;
		}
		deleteBulkTemplateAction() {
			const templateIds = this.#getSelectedTemplateIds();
			if (templateIds.length === 0) {
				return;
			}
			BX.ajax.runComponentAction(this.#componentName, 'deleteBulkTemplate', {
				mode: 'class',
				data: {
					ids: templateIds
				}
			}).then(() => {
				this.#reloadGrid();
			}).catch(response => {
				getMessageBox().MessageBox.alert(response.errors[0].message);
			});
		}
		editTemplateAction(id) {
			openTemplateEditor(id);
		}
		openJournalAction(id) {
			return openTemplateJournal(this.#journalUrl, id, this.#journalEntryParam);
		}
		deleteTemplateAction(id) {
			const {
				MessageBox,
				MessageBoxButtons
			} = getMessageBox();
			new MessageBox({
				message: main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_DELETE_CONFIRMATION'),
				okCaption: main_core.Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_DELETE_OK_CAPTION_TEXT'),
				onOk: messageBox => {
					BX.ajax.runComponentAction(this.#componentName, 'deleteTemplate', {
						mode: 'class',
						data: {
							id
						}
					}).then(() => {
						this.#reloadGrid();
						messageBox.close();
					}).catch(response => {
						MessageBox.alert(response.errors[0].message);
						messageBox.close();
					});
				},
				buttons: MessageBoxButtons.OK_CANCEL,
				popupOptions: {
					events: {
						onAfterShow: event => {
							const okBtn = event.getTarget().getButton('ok');
							if (okBtn) {
								okBtn.getContainer().focus();
							}
						}
					}
				},
				useAirDesign: true
			}).show();
		}
		#reloadGrid() {
			const grid = this.#getGrid();
			if (grid) {
				grid.reload();
			}
		}
		#getGrid() {
			if (this.#gridId) {
				return BX.Main.gridManager && BX.Main.gridManager.getInstanceById(this.#gridId);
			}
			return null;
		}
		applyActionPanelValues() {
			const grid = this.#getGrid();
			const actionsPanel = grid?.getActionsPanel();
			if (!main_core.Type.isObject(grid) || !main_core.Type.isObject(actionsPanel)) {
				return;
			}
			const action = actionsPanel.getValues();
			if (!Object.prototype.hasOwnProperty.call(action, 'groupAction')) {
				return;
			}
			if (action.groupAction === 'delete') {
				this.deleteBulkTemplateAction();
			}
		}
	}
	function getMessageBox() {
		return main_core.Reflection.getClass('BX.UI.Dialogs');
	}

	exports.TemplateProcesses = TemplateProcesses;

})(this.BX.Bizproc.Component = this.BX.Bizproc.Component || {}, BX);
//# sourceMappingURL=script.js.map
