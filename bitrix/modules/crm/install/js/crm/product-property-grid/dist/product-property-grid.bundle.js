/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	function mapActionResponse(response) {
		if (!main_core.Type.isPlainObject(response) || !('data' in response)) {
			throw new TypeError('Invalid product property operation response.');
		}
		const {
			data
		} = response;
		if (!main_core.Type.isPlainObject(data) || !('result' in data || 'token' in data)) {
			throw new TypeError('Invalid product property operation data.');
		}
		return data;
	}
	function mapStepResponse(response) {
		const data = mapActionResponse(response);
		if (!['PROGRESS', 'COMPLETED'].includes(data.STATUS) || !['running', 'done', 'failed'].includes(data.result) || !Number.isInteger(data.NEXT_STEP_NO)) {
			throw new TypeError('Invalid product property step response.');
		}
		return data;
	}

	const CONTROLLER = 'crm.v2.ProductPropertyGrid';
	class ProductPropertyGridApi {
		async deleteRow(id) {
			return mapActionResponse(await this.#post('deleteRow', {
				id
			}));
		}
		async start(scope) {
			return mapActionResponse(await this.#post('start', scope));
		}
		async step(token, stepNo) {
			return mapStepResponse(await this.#post('step', {
				token,
				stepNo
			}));
		}
		async retry(token) {
			return mapActionResponse(await this.#post('retry', {
				token
			}));
		}
		async status(token) {
			const response = await main_core.ajax.runAction(`${CONTROLLER}.status`, {
				method: 'GET',
				getParameters: {
					token
				}
			});
			return mapActionResponse(response);
		}
		async cancel(token) {
			return mapActionResponse(await this.#post('cancel', {
				token
			}));
		}
		#post(action, data) {
			return main_core.ajax.runAction(`${CONTROLLER}.${action}`, {
				method: 'POST',
				data
			});
		}
	}
	const productPropertyGridApi = new ProductPropertyGridApi();

	function formatCount(count) {
		const languageId = (main_core.Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
		const locale = languageId === 'kz' ? 'kk-KZ' : languageId;
		return new Intl.NumberFormat(locale, {
			minimumFractionDigits: 0,
			maximumFractionDigits: 0
		}).format(count);
	}

	const controller = 'crm.v2.ProductPropertyGrid';
	class BulkOperation {
		#api;
		#processClass;
		#processState;
		#processDependenciesPromise = null;
		#notify;
		#storage;
		#storageKey;
		#reload;
		#active = null;
		#starting = false;
		#resuming = false;
		#canceling = false;
		#process = null;
		#completed = false;
		#destroyed = false;
		#scope = null;
		#draftRows = [];
		#processedItems = 0;
		#totalItems = 0;
		#processedEditedRows = new Map();
		#restoreFailureNotified = false;
		constructor(gridId, reload, dependencies = {}) {
			this.#api = dependencies.api ?? productPropertyGridApi;
			this.#processClass = dependencies.processClass ?? null;
			this.#processState = dependencies.processState ?? null;
			this.#notify = dependencies.notify ?? (options => BX.UI.Notification.Center.notify(options));
			try {
				this.#storage = dependencies.storage ?? window.sessionStorage;
			} catch {
				this.#storage = undefined;
			}
			this.#storageKey = `crm.product-property-grid.${gridId}`;
			this.#reload = reload;
		}
		get activeToken() {
			return this.#active?.token ?? null;
		}
		get nextStepNo() {
			return this.#active?.stepNo ?? null;
		}
		destroy() {
			this.#destroyed = true;
			this.#closeProcess();
		}
		filterPreviouslySavedRows(scope) {
			if (scope.mode !== 'editSelected' || this.#processedEditedRows.size === 0) {
				return scope;
			}
			return {
				mode: 'editSelected',
				rows: scope.rows.filter(row => !this.#wasAlreadySaved(row))
			};
		}
		persistDrafts(rows, visibleIds) {
			if (this.#scope?.mode !== 'editSelected' && this.#draftRows.length === 0) {
				return;
			}
			const visible = new Set(visibleIds);
			const edited = new Set(rows.map(row => row.id));
			const drafts = new Map(this.#draftRows.filter(row => !this.#wasAlreadySaved(row) && (!visible.has(row.id) || edited.has(row.id))).map(row => [row.id, row]));
			for (const row of rows) {
				if (!this.#wasAlreadySaved(row)) {
					drafts.set(row.id, row);
				}
			}
			this.#draftRows = [...drafts.values()];
			this.#persist();
		}
		restoreDrafts(grid) {
			if (!grid) {
				return;
			}
			if (!this.#active && this.#draftRows.length === 0) {
				this.#restoreSavedOperation();
			}
			if (this.#draftRows.length === 0) {
				return;
			}
			const restored = [];
			for (const draft of this.#draftRows) {
				if (this.#wasAlreadySaved(draft)) {
					continue;
				}
				const row = grid.getRows().getById(draft.id);
				if (!row || row.isEdit()) {
					continue;
				}
				const original = {
					...row.getEditData()
				};
				row.setEditData({
					...original,
					...draft.fields
				});
				row.select();
				restored.push({
					row,
					original
				});
			}
			if (restored.length === 0) {
				return;
			}
			grid.adjustRows();
			const editButton = grid.getContainer().querySelector('#grid_edit_button > button');
			editButton?.click();
			const editorOpened = restored.some(({
				row
			}) => row.isEdit());
			for (const {
				row,
				original
			} of restored) {
				row.setEditData(original);
			}
			if (!editorOpened && !this.#restoreFailureNotified) {
				this.#restoreFailureNotified = true;
				this.#showError();
			} else if (editorOpened) {
				this.#restoreFailureNotified = false;
			}
		}
		async run(scope) {
			if (this.#active || this.#starting || this.#resuming || this.#canceling || this.#destroyed) {
				return;
			}
			this.#starting = true;
			try {
				const started = await this.#api.start(scope);
				this.#scope = scope;
				this.#draftRows = scope.mode === 'editSelected' ? scope.rows : [];
				this.#processedItems = 0;
				this.#totalItems = started.totalItems;
				this.#completed = false;
				this.#save({
					token: started.token,
					stepNo: started.nextStepNo
				});
				await this.#startProcess();
			} catch {
				this.#showError();
			} finally {
				this.#starting = false;
			}
		}
		async retry() {
			if (!this.#active || this.#starting || this.#resuming || this.#canceling || this.#destroyed) {
				return;
			}
			this.#resuming = true;
			const active = this.#active;
			try {
				const result = await this.#api.retry(active.token);
				if (this.#active !== active || this.#canceling || this.#destroyed) {
					return;
				}
				this.#save({
					token: active.token,
					stepNo: result.nextStepNo
				});
				await this.#startProcess();
			} catch {
				if (this.#active === active && !this.#canceling && !this.#destroyed) {
					this.#showError(true);
				}
			} finally {
				this.#resuming = false;
			}
		}
		async recover() {
			if (this.#starting || this.#resuming || this.#canceling || this.#destroyed) {
				return;
			}
			const active = this.#active ?? this.#restoreSavedOperation();
			if (!active) {
				return;
			}
			this.#resuming = true;
			try {
				const status = await this.#api.status(active.token);
				if (this.#active !== active || this.#canceling || this.#destroyed) {
					return;
				}
				await this.#handleRecoveredStatus(active, status);
			} catch (error) {
				if (this.#active !== active || this.#canceling || this.#destroyed) {
					return;
				}
				if (this.#isLostSession(error)) {
					this.#clear(true);
					this.#closeProcess();
					this.#showError();
				} else {
					this.#showError(true);
				}
			} finally {
				this.#resuming = false;
			}
		}
		async #handleRecoveredStatus(active, status) {
			this.#processedItems = status.processedItems;
			this.#totalItems = status.totalItems;
			this.#recordProcessedRows(status.processedItems);
			if (status.result === 'done' || status.result === 'cancelled') {
				this.#clear();
				this.#closeProcess();
				this.#reload();
			} else if (status.result === 'failed') {
				this.#save({
					token: active.token,
					stepNo: status.nextStepNo
				});
				this.#showPartial(status.processedItems, status.totalItems, status.errors);
			} else {
				await this.#startProcess();
			}
		}
		#restoreSavedOperation() {
			try {
				const saved = JSON.parse(this.#storage?.getItem(this.#storageKey) ?? 'null');
				if (Array.isArray(saved?.draftRows)) {
					this.#draftRows = saved.draftRows;
				}
				if (Number.isSafeInteger(saved?.processedItems)) {
					this.#processedItems = saved.processedItems;
				}
				if (Number.isSafeInteger(saved?.totalItems)) {
					this.#totalItems = saved.totalItems;
				}
				if (Array.isArray(saved?.processedRows)) {
					this.#processedEditedRows = new Map(saved.processedRows.filter(row => Number.isSafeInteger(row?.id) && row.id > 0 && main_core.Type.isPlainObject(row.fields)).map(row => [row.id, row.fields]));
				}
				if (saved?.scope?.mode === 'editSelected' || saved?.scope?.mode === 'deleteSelected' || saved?.scope?.mode === 'deleteAll') {
					const scope = saved.scope;
					this.#scope = scope;
					this.#recordProcessedRows(this.#processedItems);
				}
				if (main_core.Type.isStringFilled(saved?.token) && Number.isSafeInteger(saved?.stepNo)) {
					this.#active = saved;
					return saved;
				}
			} catch {
			}
			return null;
		}
		async cancel() {
			if (!this.#active || this.#canceling || this.#destroyed) {
				return;
			}
			this.#canceling = true;
			const active = this.#active;
			try {
				await this.#api.cancel(active.token);
				if (this.#active !== active) {
					return;
				}
				this.#clear(true);
				this.#closeProcess();
			} catch {
				this.#showError(true);
			} finally {
				this.#canceling = false;
			}
		}
		async #loadProcessDependencies() {
			if (this.#processClass && this.#processState) {
				return;
			}
			this.#processDependenciesPromise ??= main_core.Runtime.loadExtension('ui.stepprocessing').then(extension => {
				this.#processClass ??= extension.Process;
				this.#processState ??= extension.ProcessState;
			}).catch(error => {
				this.#processDependenciesPromise = null;
				throw error;
			});
			await this.#processDependenciesPromise;
		}
		async #startProcess() {
			if (!this.#active || this.#destroyed) {
				return;
			}
			await this.#loadProcessDependencies();
			if (!this.#active || !this.#processClass || !this.#processState || this.#canceling || this.#destroyed) {
				return;
			}
			this.#closeProcess();
			const isDeletion = this.#scope?.mode === 'deleteSelected' || this.#scope?.mode === 'deleteAll';
			const summary = this.#message(isDeletion ? 'DELETE_PROCESS_SUMMARY' : 'COMPLETED');
			const processOptions = {
				controller,
				params: {
					token: this.#active.token,
					stepNo: this.#active.stepNo
				},
				queue: [{
					action: 'step',
					title: summary,
					progressBarTitle: this.#message(isDeletion ? 'DELETE_PROCESS_PROGRESS' : 'COMPLETED'),
					handlers: {
						RequestStart: data => {
							if (process === this.#process) {
								data.set('stepNo', String(this.#active?.stepNo ?? 0));
							}
						},
						StepCompleted: (status, result) => {
							this.#onStepCompleted(status, result, process);
						},
						RequestStop: () => {
							if (process === this.#process && !this.#canceling) {
								void this.cancel();
							}
						}
					}
				}],
				messages: {
					DialogTitle: this.#message(isDeletion ? 'DELETE_PROCESS_TITLE' : 'COMPLETED'),
					DialogSummary: summary
				},
				handlers: {
					StateChanged: state => {
						if (process !== this.#process || this.#destroyed) {
							return;
						}
						if (state === this.#processState?.completed && this.#completed) {
							this.#closeProcess();
						}
						if (state === this.#processState?.error) {
							this.#showError(true);
						}
					},
					dialogClosed: () => {
						if (process === this.#process && process.getState() !== this.#processState?.running) {
							this.#process = null;
						}
					}
				},
				showButtons: {
					start: !isDeletion,
					stop: true,
					close: true
				}
			};
			const process = new this.#processClass(processOptions);
			this.#process = process;
			process.showDialog();
			if (isDeletion && this.#totalItems > 0) {
				process.getDialog().setProgressBar(this.#totalItems, this.#processedItems, this.#message('DELETE_PROCESS_PROGRESS'));
			}
			process.start();
		}
		#onStepCompleted(status, result, process) {
			if (process !== this.#process || this.#completed || this.#canceling || this.#destroyed) {
				return;
			}
			if (!this.#active || result.STATUS !== status || !Number.isSafeInteger(result.NEXT_STEP_NO)) {
				this.#showError(true);
				return;
			}
			const stepNo = result.NEXT_STEP_NO;
			if (stepNo < this.#active.stepNo) {
				this.#showError(true);
				return;
			}
			this.#processedItems = result.PROCESSED_ITEMS;
			this.#totalItems = result.TOTAL_ITEMS;
			this.#recordProcessedRows(result.PROCESSED_ITEMS);
			this.#save({
				token: this.#active.token,
				stepNo
			});
			process.setParam('stepNo', stepNo);
			if (status === 'COMPLETED' && result.result === 'done' && !this.#completed) {
				const isDeletion = this.#scope?.mode === 'deleteSelected' || this.#scope?.mode === 'deleteAll';
				this.#completed = true;
				this.#clear();
				this.#reload();
				if (!isDeletion) {
					this.#notify({
						content: main_core.Text.encode(this.#message('SAVE_SUCCESS'))
					});
				}
			} else if (status === 'COMPLETED' && result.result === 'failed') {
				this.#showPartial(result.PROCESSED_ITEMS, result.TOTAL_ITEMS, result.errors, result.SUMMARY);
			}
		}
		#closeProcess() {
			const process = this.#process;
			this.#process = null;
			process?.stop();
			process?.closeDialog();
		}
		#showPartial(processed, total, errors, summary) {
			const fallback = this.#message('PARTIAL_RESULT', {
				'#PROCESSED#': formatCount(processed),
				'#TOTAL#': formatCount(total)
			});
			const lines = [summary || main_core.Text.encode(fallback)];
			for (const error of errors ?? []) {
				lines.push(main_core.Text.encode(this.#message('ROW_ERROR', {
					'#ID#': String(error.id),
					'#MESSAGE#': error.message
				})));
			}
			if (this.#scope?.mode === 'editSelected') {
				this.#reload();
			}
			this.#notify({
				content: lines.join('<br>'),
				autoHide: false,
				actions: [{
					id: 'retry',
					title: this.#message('RETRY'),
					events: {
						click: () => {
							void this.retry();
						}
					}
				}, {
					id: 'cancel',
					title: this.#message('CANCEL'),
					events: {
						click: () => {
							void this.cancel();
						}
					}
				}]
			});
		}
		#showError(recoverable = false) {
			this.#notify({
				content: main_core.Text.encode(this.#message('NETWORK_ERROR')),
				autoHide: !recoverable,
				actions: recoverable ? [{
					id: 'retry',
					title: this.#message('RETRY'),
					events: {
						click: () => {
							void this.recover();
						}
					}
				}] : []
			});
		}
		#message(suffix, replacements) {
			return main_core.Loc.getMessage(`CRM_PRODUCT_PROPERTY_GRID_${suffix}`, replacements) ?? '';
		}
		#isLostSession(error) {
			if (!main_core.Type.isPlainObject(error) || !Array.isArray(error.errors)) {
				return false;
			}
			return error.errors.some(item => main_core.Type.isPlainObject(item) && main_core.Type.isString(item.code) && ['CRM_PRODUCT_PROPERTY_GRID_INVALID_REQUEST', 'invalid_authentication'].includes(item.code));
		}
		#recordProcessedRows(processedItems) {
			if (this.#scope?.mode !== 'editSelected') {
				return;
			}
			for (const row of this.#scope.rows.slice(0, processedItems)) {
				this.#processedEditedRows.set(row.id, row.fields);
			}
		}
		#wasAlreadySaved(row) {
			const savedFields = this.#processedEditedRows.get(row.id);
			if (!savedFields) {
				return false;
			}
			const fields = Object.entries(row.fields);
			return fields.length === Object.keys(savedFields).length && fields.every(([name, value]) => String(value) === String(savedFields[name]));
		}
		#save(operation) {
			this.#active = operation;
			this.#persist();
		}
		#persist() {
			try {
				this.#storage?.setItem(this.#storageKey, JSON.stringify({
					...this.#active,
					scope: this.#scope,
					draftRows: this.#draftRows,
					processedItems: this.#processedItems,
					totalItems: this.#totalItems,
					processedRows: [...this.#processedEditedRows].map(([id, fields]) => ({
						id,
						fields
					}))
				}));
			} catch {
			}
		}
		#clear(keepDrafts = false) {
			this.#active = null;
			this.#scope = null;
			if (keepDrafts) {
				this.#persist();
				return;
			}
			this.#draftRows = [];
			this.#processedItems = 0;
			this.#totalItems = 0;
			this.#processedEditedRows.clear();
			try {
				this.#storage?.removeItem(this.#storageKey);
			} catch {
			}
		}
	}

	const editableFields = ['NAME', 'SORT', 'ACTIVE', 'IS_REQUIRED', 'MULTIPLE', 'FILTRABLE', 'XML_ID'];
	function collectSelectedIds(grid) {
		return [...new Set(grid.getRows().getSelectedIds().map(value => Number(value)).filter(id => Number.isSafeInteger(id) && id > 0))];
	}
	function collectVisibleIds(grid) {
		return grid.getRows().getBodyChild().filter(row => row.isShown()).map(row => Number(row.getId())).filter(id => Number.isSafeInteger(id) && id > 0);
	}
	function collectEditedRows(grid) {
		return grid.getRows().getSelected().flatMap(row => {
			const id = Number(row.getId());
			if (!Number.isSafeInteger(id) || id <= 0) {
				return [];
			}
			const original = row.getEditData();
			const current = row.getEditorValue();
			const fields = {};
			for (const field of editableFields) {
				const value = current[field];
				if ((main_core.Type.isString(value) || main_core.Type.isNumber(value)) && String(value) !== String(original[field] ?? '')) {
					fields[field] = value;
				}
			}
			return Object.keys(fields).length > 0 ? [{
				id,
				fields
			}] : [];
		});
	}

	const editButtonId = 'grid_edit_button';
	class ProductPropertyGrid {
		static #instances = new Map();
		#options;
		#bulk;
		#deletingRow = false;
		#deleteDialogLoading = false;
		#editHiddenForAll = false;
		#destroyed = false;
		#sliderEventEmitter;
		constructor(options) {
			this.#options = options;
			this.#bulk = new BulkOperation(options.gridId, () => this.reload());
			const rootWindow = window.top;
			this.#sliderEventEmitter = rootWindow.BX?.Event?.EventEmitter ?? main_core_events.EventEmitter;
			this.#sliderEventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.#onSliderClose);
			this.#sliderEventEmitter.subscribe('SidePanel.Slider:onDestroy', this.#onSliderDestroy);
			main_core_events.EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteRow', this.#onDeleteRow);
			main_core_events.EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteSelected', this.#onDeleteSelected);
			main_core_events.EventEmitter.subscribe('CRM:ProductPropertyGrid:editSelected', this.#onEditSelected);
			main_core_events.EventEmitter.subscribe('CRM:ProductPropertyGrid:deleteAll', this.#onDeleteAll);
			main_core_events.EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
			main_core_events.EventEmitter.subscribe('Grid::allRowsSelected', this.#onSelectionChanged);
			main_core_events.EventEmitter.subscribe('Grid::allRowsUnselected', this.#onSelectionChanged);
			main_core_events.EventEmitter.subscribe('BX.Main.Grid:onBeforeReload', this.#onBeforeGridReload);
			main_core.Event.bind(document, 'click', this.#onEditClick, true);
			main_core.Event.bind(window, 'pagehide', this.#onPageHide);
			this.#bulk.restoreDrafts(this.#grid());
			void this.#bulk.recover();
			this.#syncEditAction();
		}
		static init(options) {
			const existing = ProductPropertyGrid.#instances.get(options.gridId);
			if (existing) {
				existing.#options = options;
				return existing;
			}
			const instance = new ProductPropertyGrid(options);
			ProductPropertyGrid.#instances.set(options.gridId, instance);
			return instance;
		}
		get scopeCount() {
			return this.#options.scopeCount;
		}
		reload() {
			BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#sliderEventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.#onSliderClose);
			this.#sliderEventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.#onSliderDestroy);
			main_core_events.EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteRow', this.#onDeleteRow);
			main_core_events.EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteSelected', this.#onDeleteSelected);
			main_core_events.EventEmitter.unsubscribe('CRM:ProductPropertyGrid:editSelected', this.#onEditSelected);
			main_core_events.EventEmitter.unsubscribe('CRM:ProductPropertyGrid:deleteAll', this.#onDeleteAll);
			main_core_events.EventEmitter.unsubscribe('Grid::updated', this.#onGridUpdated);
			main_core_events.EventEmitter.unsubscribe('Grid::allRowsSelected', this.#onSelectionChanged);
			main_core_events.EventEmitter.unsubscribe('Grid::allRowsUnselected', this.#onSelectionChanged);
			main_core_events.EventEmitter.unsubscribe('BX.Main.Grid:onBeforeReload', this.#onBeforeGridReload);
			main_core.Event.unbind(document, 'click', this.#onEditClick, true);
			main_core.Event.unbind(window, 'pagehide', this.#onPageHide);
			this.#bulk.destroy();
			ProductPropertyGrid.#instances.delete(this.#options.gridId);
		}
		#onSliderDestroy = event => {
			const sliderEvent = event.getData()?.[0];
			if (sliderEvent?.getSlider?.()?.getFrameWindow?.() !== window) {
				return;
			}
			this.#persistDrafts();
			this.destroy();
		};
		#onSliderClose = event => {
			const sliderEvent = event.getData()?.[0];
			const slider = sliderEvent?.getSlider?.();
			const sliderUrl = slider?.getUrl?.();
			if (!main_core.Type.isStringFilled(sliderUrl)) {
				return;
			}
			const sliderAddress = new URL(sliderUrl, window.location.href);
			const editAddress = new URL(this.#options.editUrl, window.location.href);
			if (sliderAddress.origin === editAddress.origin && sliderAddress.pathname === editAddress.pathname && slider?.getData?.()?.get?.('crmProductPropertySaveSucceeded') === true) {
				this.reload();
			}
		};
		#onDeleteRow = event => {
			const id = Number(event.getData()?.id);
			if (!Number.isSafeInteger(id) || id <= 0 || this.#deletingRow) {
				return;
			}
			const restoreFocus = this.#grid()?.getContainer?.()?.querySelector(`.main-grid-row-body[data-id="${id}"] .main-grid-row-action-button`) ?? null;
			this.#confirmDelete('DELETE_ROW_CONFIRM', 'DELETE_ROW_CONTENT', {
				'#ID#': String(id)
			}, () => {
				this.#deletingRow = true;
				void productPropertyGridApi.deleteRow(id).then(() => {
					this.reload();
				}).catch(() => {
					this.#notify('DELETE_FAILED');
				}).finally(() => {
					this.#deletingRow = false;
				});
			}, restoreFocus);
		};
		#onDeleteSelected = () => {
			const grid = this.#grid();
			if (!grid) {
				return;
			}
			if (grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked) {
				main_core_events.EventEmitter.emit('CRM:ProductPropertyGrid:deleteAll', {
					scopeCount: this.#options.scopeCount,
					filter: this.#options.filter
				});
				return;
			}
			const ids = collectSelectedIds(grid);
			if (ids.length === 0) {
				this.#notify('NOTHING_SELECTED');
				return;
			}
			this.#confirmDelete('DELETE_SELECTED_CONFIRM', 'DELETE_SELECTED_CONTENT', {
				'#COUNT#': formatCount(ids.length)
			}, () => {
				void this.#bulk.run({
					mode: 'deleteSelected',
					ids
				});
			}, grid.getContainer?.()?.querySelector('#grid_remove_button_control') ?? null);
		};
		#onEditSelected = () => {
			const grid = this.#grid();
			if (!grid) {
				return;
			}
			if (grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked) {
				this.#notify('EDIT_ALL_UNSUPPORTED');
				return;
			}
			if (collectSelectedIds(grid).length === 0) {
				this.#notify('NOTHING_SELECTED');
				return;
			}
			const scope = this.#bulk.filterPreviouslySavedRows({
				mode: 'editSelected',
				rows: collectEditedRows(grid)
			});
			if (scope.mode === 'editSelected' && scope.rows.length > 0) {
				void this.#bulk.run(scope);
			}
		};
		#onDeleteAll = event => {
			const {
				scopeCount,
				filter
			} = event.getData();
			const normalizedFilter = this.#normalizeClientFilter(filter);
			if (!Number.isSafeInteger(scopeCount) || scopeCount <= 0 || normalizedFilter === null) {
				return;
			}
			this.#confirmDelete('DELETE_ALL_CONFIRM', 'DELETE_BULK_CONTENT', {
				'#COUNT#': formatCount(scopeCount)
			}, () => {
				void this.#bulk.run({
					mode: 'deleteAll',
					filter: normalizedFilter
				});
			}, this.#grid()?.getContainer?.()?.querySelector('#grid_remove_button_control') ?? null);
		};
		async #confirmDelete(titleKey, contentKey, replacements, onConfirm, restoreFocus) {
			if (this.#deleteDialogLoading) {
				return;
			}
			this.#deleteDialogLoading = true;
			try {
				const [popupExtension, buttonExtension] = await Promise.all([main_core.Runtime.loadExtension('main.popup'), main_core.Runtime.loadExtension('ui.buttons')]);
				const {
					Popup
				} = popupExtension;
				const {
					AirButtonStyle,
					Button,
					ButtonSize
				} = buttonExtension;
				const title = this.#message(titleKey, replacements);
				const dialog = new Popup({
					titleBar: title,
					ariaLabel: title,
					content: main_core.Dom.create('div', {
						text: this.#message(contentKey, replacements),
						attrs: {
							'data-testid': 'crm-product-property-delete-dialog-content'
						}
					}),
					buttons: [new Button({
						text: this.#message('DELETE_DIALOG_DELETE'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: {
							testid: 'crm-product-property-delete-dialog-confirm'
						},
						onclick: () => {
							dialog.close();
							onConfirm();
							return {};
						}
					}), new Button({
						text: this.#message('DELETE_DIALOG_CANCEL'),
						size: ButtonSize.LARGE,
						style: AirButtonStyle.OUTLINE,
						useAirDesign: true,
						dataset: {
							testid: 'crm-product-property-delete-dialog-cancel',
							autofocus: ''
						},
						onclick: () => {
							dialog.close();
							return {};
						}
					})],
					closeIcon: true,
					closeByEsc: true,
					autoHide: true,
					overlay: true,
					cacheable: false,
					focusTrap: {
						initialFocus: '[data-autofocus]',
						restoreFocus: restoreFocus ?? true
					}
				});
				dialog.show();
			} catch {
				this.#notify('DELETE_FAILED');
			} finally {
				this.#deleteDialogLoading = false;
			}
		}
		#grid() {
			return BX.Main?.gridManager?.getInstanceById?.(this.#options.gridId);
		}
		#persistDrafts() {
			const grid = this.#grid();
			if (grid) {
				this.#bulk.persistDrafts(collectEditedRows(grid), collectVisibleIds(grid));
			}
		}
		#onPageHide = event => {
			this.#persistDrafts();
			if (!event.persisted) {
				this.destroy();
			}
		};
		#onBeforeGridReload = event => {
			const [grid] = event.getData();
			if (grid?.getId?.() === this.#options.gridId) {
				this.#persistDrafts();
			}
		};
		#message(suffix, replacements) {
			return main_core.Loc.getMessage(`CRM_PRODUCT_PROPERTY_GRID_${suffix}`, replacements) ?? '';
		}
		#normalizeClientFilter(filter) {
			const normalized = Array.isArray(filter) && filter.length === 0 ? {} : filter;
			return main_core.Type.isPlainObject(normalized) ? normalized : null;
		}
		#notify(suffix) {
			BX.UI.Notification.Center.notify({
				content: main_core.Text.encode(this.#message(suffix))
			});
		}
		#onSelectionChanged = () => {
			this.#syncEditAction();
		};
		#syncEditAction() {
			const panel = this.#grid()?.getActionsPanel?.();
			if (!panel) {
				return;
			}
			if (panel.getForAllCheckbox?.()?.checked) {
				if (panel.hideControl) {
					panel.hideControl(editButtonId);
					this.#editHiddenForAll = true;
				}
			} else if (this.#editHiddenForAll && panel.showControl) {
				panel.showControl(editButtonId);
				this.#editHiddenForAll = false;
			}
		}
		#onGridUpdated = event => {
			const [grid] = event.getData();
			if (grid?.getId?.() !== this.#options.gridId) {
				return;
			}
			this.#syncEditAction();
			this.#bulk.restoreDrafts(this.#grid());
			const scope = grid.getContainer()?.querySelector('[data-role="crm-product-property-grid-scope"]');
			const count = Number(scope?.dataset.scopeCount);
			if (!scope || !Number.isSafeInteger(count) || count < 0) {
				return;
			}
			let filter = null;
			try {
				filter = JSON.parse(scope.dataset.filter ?? '');
			} catch {
				return;
			}
			const normalizedFilter = this.#normalizeClientFilter(filter);
			if (normalizedFilter === null) {
				return;
			}
			this.#options = {
				...this.#options,
				scopeCount: count,
				filter: normalizedFilter
			};
		};
		#onEditClick = event => {
			const target = event.target;
			if (!main_core.Type.isElementNode(target)) {
				return;
			}
			const editButton = target.closest('#grid_edit_button_control');
			const grid = this.#grid();
			if (editButton && grid?.getContainer?.()?.contains(editButton) && grid.getActionsPanel?.()?.getForAllCheckbox?.()?.checked) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.#notify('EDIT_ALL_UNSUPPORTED');
			}
		};
	}
	const scannedOptions = new WeakMap();
	function scanGrid() {
		document.querySelectorAll('[data-role="crm-product-property-grid"]').forEach(node => {
			const options = node.dataset.options;
			if (!options || scannedOptions.get(node) === options) {
				return;
			}
			try {
				ProductPropertyGrid.init(JSON.parse(options));
				scannedOptions.set(node, options);
			} catch {
			}
		});
	}
	function bootstrap() {
		if (!document.body) {
			main_core.Event.bindOnce(document, 'DOMContentLoaded', bootstrap);
			return;
		}
		scanGrid();
		new MutationObserver(scanGrid).observe(document.body, {
			childList: true,
			subtree: true
		});
	}
	bootstrap();

	exports.ProductPropertyGrid = ProductPropertyGrid;
	exports.ProductPropertyGridApi = ProductPropertyGridApi;
	exports.productPropertyGridApi = productPropertyGridApi;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Event);
//# sourceMappingURL=product-property-grid.bundle.js.map
