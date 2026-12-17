/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_sidepanel, ui_notification, ui_buttons, ui_system_dialog, ui_stepprocessing, ui_system_alert) {
	'use strict';

	class CountryNotice {
		#alert;
		#accept;
		#reject;
		#close;
		#onAccept;
		#onReject;
		constructor(data, onAccept, onReject, onHide) {
			const content = document.createElement('div');
			const title = document.createElement('strong');
			title.textContent = data.title;
			const description = document.createElement('p');
			description.className = 'crm-requisite-preset-list__country-notice-description';
			description.textContent = data.text;
			this.#accept = document.createElement('button');
			this.#accept.type = 'button';
			this.#accept.textContent = data.acceptText;
			this.#onAccept = onAccept;
			this.#onReject = onReject;
			main_core.Event.bind(this.#accept, 'click', onAccept);
			this.#reject = document.createElement('button');
			this.#reject.type = 'button';
			this.#reject.textContent = data.rejectText;
			main_core.Event.bind(this.#reject, 'click', onReject);
			content.append(title, description, this.#accept, this.#reject);
			this.#alert = new ui_system_alert.Alert({
				design: ui_system_alert.AlertDesign.tintedWarning,
				content,
				hasCloseButton: true,
				events: {
					closeButtonClick: onHide
				}
			});
			main_core.Dom.addClass(this.#alert.render(), 'crm-requisite-preset-list__country-notice');
			this.#close = this.#alert.render().querySelector('.ui-system-alert__close-button');
			this.#close?.setAttribute('aria-label', data.hideText);
		}
		render() {
			return this.#alert.render();
		}
		setPending(pending) {
			this.#accept.disabled = pending;
			this.#reject.disabled = pending;
			if (this.#close) {
				this.#close.disabled = pending;
			}
		}
		destroy() {
			main_core.Event.unbind(this.#accept, 'click', this.#onAccept);
			main_core.Event.unbind(this.#reject, 'click', this.#onReject);
			this.#alert.destroy();
		}
	}

	const ACTION = 'crm.v2.RequisitePreset.Editor';
	class PresetService {
		async get(id) {
			return this.#request('get', id === undefined ? {} : {
				id
			});
		}
		async create(values) {
			const data = {
				fields: this.#fields(values),
				source: values.source,
				...(values.source === 'sample' ? {
					sampleId: values.sampleId
				} : {})
			};
			await this.#request('create', data);
		}
		async update(id, values) {
			await this.#request('update', {
				id,
				fields: this.#fields(values)
			});
		}
		async setDefault(id, ownerType) {
			await this.#request('setDefault', {
				id,
				ownerType
			});
		}
		async changeCurrentCountry(change) {
			await this.#request('changeCurrentCountry', {
				change
			});
		}
		#fields(values) {
			return {
				NAME: values.name,
				ACTIVE: values.active ? 'Y' : 'N',
				SORT: values.sort
			};
		}
		async #request(action, data) {
			try {
				const response = await main_core.ajax.runAction(`${ACTION}.${action}`, {
					data
				});
				return response.data;
			} catch (error) {
				const requestError = error;
				const message = requestError?.errors?.[0]?.message ?? requestError?.message;
				throw new Error(main_core.Type.isString(message) ? message : main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_ACTION_ERROR') ?? '');
			}
		}
	}

	const CONTROLLER = 'crm.v2.RequisitePreset.Batch';
	const MAX_VISIBLE_ERRORS = 100;
	const PublicProcessClass = ui_stepprocessing.Process;
	class PresetBatchProcess extends PublicProcessClass {
		#onReload;
		#onNotify;
		#stopRequested = false;
		#disposed = false;
		#requestPromise = null;
		#cancelPromise = null;
		#finalizePromise = null;
		#destroyPromise = null;
		#token = null;
		#cancelingAction = null;
		#lastResult = null;
		#handledSteps = new Set();
		#errors = [];
		#reloaded = false;
		#awaitingFinalize = false;
		constructor(options) {
			super({
				id: options.id,
				controller: CONTROLLER,
				method: 'POST',
				showButtons: {
					start: false,
					stop: true,
					close: true
				},
				queue: [{
					action: 'prepare',
					title: '',
					progressBarTitle: ''
				}]
			});
			this.#onReload = options.onReload;
			this.#onNotify = options.onNotify;
			this.queue[0].handlers = {
				[ui_stepprocessing.ProcessCallback.StepCompleted]: (_status, result) => {
					this.#handleStep(result);
				}
			};
			this.setHandler(ui_stepprocessing.ProcessCallback.StateChanged, (state, result) => {
				this.#handleState(state, result);
			});
			this.setHandler(ui_stepprocessing.ProcessCallback.RequestFinalize, () => {
				this.#requestFinalize();
			});
			this.getDialog().setHandler('stop', () => this.cancel());
		}
		start(options) {
			if (this.#disposed) {
				return this;
			}
			if (this.isRequestRunning || this.getState() === ui_stepprocessing.ProcessState.running || this.#awaitingFinalize) {
				this.getDialog().show();
				return this;
			}
			if (this.getState() === ui_stepprocessing.ProcessState.error) {
				this.setState(ui_stepprocessing.ProcessState.intermediate);
			}
			this.#reset();
			const isEdit = options.operation === 'edit';
			const title = main_core.Loc.getMessage(isEdit ? 'CRM_REQUISITE_PRESET_LIST_BATCH_EDIT_TITLE' : 'CRM_REQUISITE_PRESET_LIST_BATCH_DELETE_TITLE') ?? '';
			const progress = main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_PROGRESS') ?? '';
			this.getDialog().setMessage('title', title);
			this.getDialog().setMessage('summary', title);
			this.queue[0].title = title;
			this.queue[0].progressBarTitle = progress;
			this.setParams({
				operation: options.operation,
				scope: options.scope,
				ids: options.ids,
				...(options.operation === 'edit' ? {
					fieldsJson: JSON.stringify(options.fields ?? {})
				} : {})
			});
			this.getDialog().show();
			super.start();
			return this;
		}
		startRequest() {
			if (this.#stopRequested || this.#disposed) {
				return null;
			}
			this.#cancelingAction = this.getAction();
			const request = super.startRequest();
			if (request) {
				this.#requestPromise = request;
			}
			return request;
		}
		cancel() {
			if (this.#cancelPromise) {
				return this.#cancelPromise;
			}
			this.#stopRequested = true;
			this.#token ??= this.getParam('PROCESS_TOKEN');
			this.#cancelingAction ??= this.getAction();
			this.getDialog().lockButton('start', true).lockButton('stop', true, true);
			this.#cancelPromise = this.#cancelAfterRequest();
			return this.#cancelPromise;
		}
		destroy() {
			if (this.#destroyPromise) {
				return this.#destroyPromise;
			}
			this.#disposed = true;
			this.#stopRequested = true;
			this.#destroyPromise = this.#destroyAfterCancel();
			return this.#destroyPromise;
		}
		#reset() {
			this.#stopRequested = false;
			this.#requestPromise = null;
			this.#cancelPromise = null;
			this.#finalizePromise = null;
			this.#token = null;
			this.#cancelingAction = null;
			this.#lastResult = null;
			this.#handledSteps.clear();
			this.#errors = [];
			this.#reloaded = false;
			this.#awaitingFinalize = false;
		}
		#handleStep(result) {
			this.#lastResult = result;
			this.#awaitingFinalize ||= result.FINALIZE === true;
			this.#token = this.getParam('PROCESS_TOKEN');
			this.#cancelingAction = this.getAction();
			const stepKey = result.STEP === null ? 'prepare' : String(result.STEP);
			if (!this.#handledSteps.has(stepKey)) {
				this.#handledSteps.add(stepKey);
				for (const error of result.ERRORS ?? []) {
					if (this.#errors.length < MAX_VISIBLE_ERRORS) {
						this.#errors.push(error);
					}
				}
			}
			if (main_core.Type.isNumber(result.NEXT_STEP) && this.#token) {
				this.setParams({
					PROCESS_TOKEN: this.#token,
					step: result.NEXT_STEP
				});
			}
		}
		#handleState(state, result) {
			if (this.#stopRequested) {
				return;
			}
			if (state === ui_stepprocessing.ProcessState.completed) {
				this.#showResult(result);
				this.#reloadOnce();
			} else if (state === ui_stepprocessing.ProcessState.error) {
				this.#reloadOnce();
			}
		}
		async #cancelAfterRequest() {
			try {
				await this.#settle(this.#requestPromise);
				if (!this.#token) {
					this.getDialog().close();
					return;
				}
				if (this.#lastResult?.STATUS !== 'COMPLETED') {
					const response = await main_core.ajax.runAction(`${CONTROLLER}.cancel`, {
						data: {
							PROCESS_TOKEN: this.#token,
							...(this.#cancelingAction ? {
								cancelingAction: this.#cancelingAction
							} : {})
						},
						method: 'POST'
					});
					this.#handleStep(response.data);
				}
				if (!this.#disposed) {
					this.#showResult(this.#lastResult ?? {});
					this.setState(ui_stepprocessing.ProcessState.completed, this.#lastResult ?? {});
					this.#reloadOnce();
				}
				this.finalizeRequest();
			} catch {
				if (!this.#disposed) {
					this.getDialog().setSummary(this.#summaryHtml(main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_CANCEL_UNCONFIRMED') ?? ''), true);
					this.setState(ui_stepprocessing.ProcessState.error);
					this.#reloadOnce();
				}
			}
		}
		#requestFinalize() {
			if (this.#finalizePromise || !this.#token) {
				return;
			}
			this.#finalizePromise = (async () => {
				try {
					if (this.#cancelPromise) {
						await this.#settle(this.#cancelPromise);
					}
					await main_core.ajax.runAction(`${CONTROLLER}.finalize`, {
						data: {
							PROCESS_TOKEN: this.#token
						},
						method: 'POST'
					});
				} catch {
					if (!this.#disposed) {
						this.#onNotify(main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_FINALIZE_ERROR') ?? '');
					}
				} finally {
					this.#awaitingFinalize = false;
				}
			})();
		}
		#showResult(result) {
			const processed = result.PROCESSED_ITEMS ?? 0;
			const succeeded = result.SUCCEEDED_ITEMS ?? 0;
			const failed = result.FAILED_ITEMS ?? 0;
			const state = result.CANCELED ? main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_CANCELED') ?? '' : result.ABORTED ? main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_ABORTED') ?? '' : '';
			const summary = main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_SUMMARY', {
				'#STATE#': state,
				'#PROCESSED#': String(processed),
				'#SUCCEEDED#': String(succeeded),
				'#FAILED#': String(failed)
			}) ?? result.SUMMARY ?? '';
			if (this.#errors.length > 0) {
				const errors = this.#errors.map(error => {
					const id = main_core.Type.isNumber(error.id) ? `#${error.id}: ` : '';
					return main_core.Text.encode(`${id}${error.message ?? error.code ?? ''}`);
				});
				if (failed > this.#errors.length) {
					errors.push(main_core.Text.encode(main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_ERRORS_TRUNCATED', {
						'#VISIBLE#': String(this.#errors.length),
						'#TOTAL#': String(failed)
					}) ?? ''));
				}
				this.getDialog().setErrors([`<div data-testid="crm-requisite-presets-batch-errors">${errors.join('<br>')}</div>`], true);
			}
			this.getDialog().setSummary(this.#summaryHtml(summary), true);
		}
		#summaryHtml(summary) {
			return `<span data-testid="crm-requisite-presets-batch-summary">${main_core.Text.encode(summary)}</span>`;
		}
		#reloadOnce() {
			if (!this.#reloaded && !this.#disposed) {
				this.#reloaded = true;
				this.#onReload();
			}
		}
		async #destroyAfterCancel() {
			await this.#settle(this.cancel());
			await this.#settle(this.#finalizePromise);
			super.destroy();
		}
		async #settle(promise) {
			try {
				await promise;
			} catch {
			}
		}
	}

	const instances = new Map();
	class RequisitePresetList {
		#options;
		#service = new PresetService();
		#editor = null;
		#notice = null;
		#pending = false;
		#disposed = false;
		#loadNumber = 0;
		#inline = null;
		#batch = null;
		#deleteConfirmation = null;
		#parentSlider;
		#onGridUpdated;
		#onSelectionChanged;
		#onParentClosed;
		#onGridInteraction;
		static create(options) {
			const existing = instances.get(options.gridId);
			if (existing) {
				return existing;
			}
			const instance = new RequisitePresetList(options);
			instances.set(options.gridId, instance);
			return instance;
		}
		static get(gridId) {
			return instances.get(gridId);
		}
		constructor(options) {
			this.#options = options;
			this.#parentSlider = main_sidepanel.SidePanel.Instance.getTopSlider();
			this.#onGridUpdated = grid => {
				if (grid?.getId?.() === this.#options.gridId) {
					this.#renderNotice();
					this.#syncEditAction();
				}
			};
			this.#onSelectionChanged = () => this.#syncEditAction();
			this.#onParentClosed = event => {
				const slider = event?.getSlider?.() ?? event;
				if (slider === this.#parentSlider) {
					this.destroy();
				}
			};
			this.#onGridInteraction = event => this.#guardGridInteraction(event);
			BX.addCustomEvent(window, 'Grid::updated', this.#onGridUpdated);
			for (const event of ['Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows']) {
				BX.addCustomEvent(window, event, this.#onSelectionChanged);
			}
			main_core.Event.bind(document, 'click', this.#onGridInteraction, {
				capture: true
			});
			main_core.Event.bind(document, 'change', this.#onGridInteraction, {
				capture: true
			});
			if (this.#parentSlider) {
				BX.addCustomEvent(window, 'SidePanel.Slider:onCloseComplete', this.#onParentClosed);
			}
			this.#renderNotice();
			this.#syncEditAction();
		}
		async add() {
			await this.#openEditor('create');
		}
		async edit(id) {
			await this.#openEditor('edit', id);
		}
		async setDefault(id, ownerType) {
			if (this.#busy() || !this.#validId(id) || ownerType !== 'company' && ownerType !== 'contact') {
				return;
			}
			this.#pending = true;
			try {
				await this.#service.setDefault(id, ownerType);
			} catch (error) {
				this.#notify(error);
			} finally {
				this.#pending = false;
				this.#reload();
			}
		}
		startEdit() {
			if (this.#busy() || this.#inline || this.#forAll()) {
				return;
			}
			const grid = this.#grid();
			const ids = this.#selectedIds();
			if (!grid || ids.length === 0) {
				return;
			}
			const fields = {};
			grid.editSelected();
			const initial = grid.getRows().getEditSelectedValues(false);
			for (const id of ids) {
				const data = initial[id];
				if (!data || !Object.keys(data).some(field => ['NAME', 'ACTIVE', 'SORT'].includes(field))) {
					grid.editSelectedCancel();
					this.#notify(new Error(main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_READ_ERROR') ?? ''));
					return;
				}
				fields[id] = Object.freeze({
					...(Object.prototype.hasOwnProperty.call(data, 'NAME') ? {
						NAME: String(data.NAME)
					} : {}),
					...(Object.prototype.hasOwnProperty.call(data, 'ACTIVE') ? {
						ACTIVE: data.ACTIVE
					} : {}),
					...(Object.prototype.hasOwnProperty.call(data, 'SORT') ? {
						SORT: data.SORT
					} : {})
				});
			}
			this.#inline = Object.freeze({
				ids: Object.freeze([...ids]),
				fields: Object.freeze(fields)
			});
		}
		saveSelected() {
			if (this.#busy() || !this.#inline) {
				return;
			}
			const edited = this.#grid()?.getRows()?.getEditSelectedValues(false) ?? {};
			const fields = this.#buildInlinePatches(edited, this.#inline);
			if (!fields) {
				return;
			}
			const ids = Object.keys(fields).map(Number);
			if (ids.length === 0) {
				this.cancelEdit();
				return;
			}
			this.#grid()?.editSelectedCancel();
			this.#inline = null;
			this.#startBatch('edit', 'selected', ids, fields);
		}
		cancelEdit() {
			if (this.#busy()) {
				return;
			}
			this.#inline = null;
			this.#grid()?.editSelectedCancel();
		}
		deleteSelected() {
			if (this.#busy() || this.#inline) {
				return;
			}
			const scope = this.#forAll() ? 'all' : 'selected';
			const ids = scope === 'all' ? [] : this.#selectedIds();
			if (scope === 'selected' && ids.length === 0) {
				return;
			}
			this.#confirmDelete(scope, Object.freeze([...ids]));
		}
		destroy() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#loadNumber++;
			this.#deleteConfirmation?.hide();
			this.#deleteConfirmation = null;
			void this.#batch?.destroy();
			this.#batch = null;
			this.#inline = null;
			this.#editor?.destroy();
			this.#editor = null;
			this.#notice?.destroy();
			this.#notice = null;
			BX.removeCustomEvent(window, 'Grid::updated', this.#onGridUpdated);
			for (const event of ['Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows']) {
				BX.removeCustomEvent(window, event, this.#onSelectionChanged);
			}
			main_core.Event.unbind(document, 'click', this.#onGridInteraction, {
				capture: true
			});
			main_core.Event.unbind(document, 'change', this.#onGridInteraction, {
				capture: true
			});
			if (this.#parentSlider) {
				BX.removeCustomEvent(window, 'SidePanel.Slider:onCloseComplete', this.#onParentClosed);
			}
			instances.delete(this.#options.gridId);
		}
		async #openEditor(mode, id) {
			if (this.#busy() || this.#inline || this.#editor || mode === 'edit' && !this.#validId(id)) {
				return;
			}
			this.#pending = true;
			const loadNumber = ++this.#loadNumber;
			try {
				const [{
					RequisitePresetEditor
				}, data] = await Promise.all([main_core.Runtime.loadExtension('crm.requisite-preset-editor'), this.#service.get(id)]);
				if (this.#disposed || loadNumber !== this.#loadNumber) {
					return;
				}
				this.#editor = RequisitePresetEditor.open({
					mode,
					data,
					onSave: values => {
						return mode === 'create' ? this.#service.create(values) : this.#service.update(id, values);
					},
					onClose: ({
						reason,
						error
					}) => {
						this.#editor = null;
						this.#pending = false;
						if (this.#disposed) {
							return;
						}
						if (reason === 'failed') {
							this.#notify(error);
						}
						if (reason === 'saved' || reason === 'failed') {
							this.#reload();
						}
					}
				});
			} catch (error) {
				if (!this.#disposed) {
					this.#notify(error);
				}
				this.#pending = false;
			}
		}
		async #changeCountry(change) {
			if (this.#busy() || this.#inline || !this.#notice) {
				return;
			}
			this.#pending = true;
			this.#notice.setPending(true);
			try {
				await this.#service.changeCurrentCountry(change);
				if (!this.#disposed) {
					this.#hideNotice();
					this.#reload();
				}
			} catch (error) {
				this.#notify(error);
			} finally {
				this.#pending = false;
				this.#notice?.setPending(false);
			}
		}
		#renderNotice() {
			if (this.#disposed || !this.#options.countryNotice) {
				return;
			}
			const root = document.querySelector('[data-testid="crm-requisite-preset-list-root"]');
			if (!root) {
				return;
			}
			if (!this.#notice) {
				this.#notice = new CountryNotice(this.#options.countryNotice, () => {
					this.#changeCountry(1);
				}, () => {
					this.#changeCountry(0);
				}, () => this.#hideNotice());
			}
			if (!root.contains(this.#notice.render())) {
				root.prepend(this.#notice.render());
			}
		}
		#hideNotice() {
			this.#notice?.destroy();
			this.#notice = null;
			this.#options.countryNotice = null;
		}
		#startBatch(operation, scope, ids, fields) {
			this.#batch ??= new PresetBatchProcess({
				id: `crm_requisite_presets_${this.#options.gridId}`,
				onReload: () => this.#reload(),
				onNotify: message => this.#notify(new Error(message))
			});
			this.#batch.start({
				operation,
				scope,
				ids,
				...(fields === undefined ? {} : {
					fields
				})
			});
		}
		#confirmDelete(scope, ids) {
			const selected = scope === 'selected';
			const title = main_core.Loc.getMessage(selected ? 'CRM_REQUISITE_PRESET_LIST_DELETE_SELECTED_TITLE' : 'CRM_REQUISITE_PRESET_LIST_DELETE_ALL_TITLE') ?? '';
			const message = main_core.Loc.getMessage(selected ? 'CRM_REQUISITE_PRESET_LIST_DELETE_SELECTED_TEXT' : 'CRM_REQUISITE_PRESET_LIST_DELETE_ALL_TEXT', {
				'#COUNT#': String(ids.length)
			}) ?? '';
			const content = document.createElement('div');
			content.textContent = message;
			content.dataset.testid = 'crm-requisite-presets-delete-confirmation';
			let settled = false;
			const release = () => {
				if (settled) {
					return false;
				}
				settled = true;
				this.#deleteConfirmation = null;
				return true;
			};
			const close = () => {
				if (!release()) {
					return false;
				}
				dialog.hide();
				return true;
			};
			const dialog = new ui_system_dialog.Dialog({
				title,
				content,
				centerButtons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_DELETE_CONFIRM') ?? '',
					dataset: {
						testid: 'crm-requisite-presets-delete-confirm'
					},
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						if (close() && !this.#disposed) {
							this.#startBatch('delete', scope, [...ids]);
						}
						return {};
					}
				}), new ui_buttons.CancelButton({
					dataset: {
						testid: 'crm-requisite-presets-delete-cancel'
					},
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						close();
						return {};
					}
				})],
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				events: {
					onShow: () => {
						const container = content.closest('.ui-system-dialog');
						container?.setAttribute('role', 'dialog');
						container?.setAttribute('aria-label', title);
					},
					onAfterShow: () => {},
					onHide: () => {
						release();
					},
					onAfterHide: () => {}
				}
			});
			this.#deleteConfirmation = dialog;
			dialog.show();
		}
		#buildInlinePatches(edited, snapshot) {
			const fields = {};
			for (const id of snapshot.ids) {
				const current = edited[id];
				const original = snapshot.fields[id];
				if (!current || !original) {
					this.#notify(new Error(main_core.Loc.getMessage('CRM_REQUISITE_PRESET_LIST_BATCH_READ_ERROR') ?? ''));
					return null;
				}
				const patch = this.#buildRowPatch(id, current, original);
				if (!patch) {
					return null;
				}
				if (Object.keys(patch).length > 0) {
					fields[id] = patch;
				}
			}
			return fields;
		}
		#buildRowPatch(id, current, original) {
			const patch = {};
			for (const field of ['NAME', 'ACTIVE', 'SORT']) {
				const value = this.#changedValue(field, current, original);
				if (value === null) {
					this.#notify(new Error(main_core.Loc.getMessage(`CRM_REQUISITE_PRESET_LIST_BATCH_INVALID_${field}`, {
						'#ID#': String(id)
					}) ?? ''));
					this.#focusInvalidCell(id, field);
					return null;
				}
				if (value !== undefined) {
					patch[field] = value;
				}
			}
			return patch;
		}
		#focusInvalidCell(id, field) {
			const root = this.#grid()?.getContainer?.() ?? document;
			root.querySelector(`tr.main-grid-row-body[data-id="${id}"] [name="${field}"]`)?.focus();
		}
		#changedValue(field, current, original) {
			if (!Object.prototype.hasOwnProperty.call(original, field) || !Object.prototype.hasOwnProperty.call(current, field) || String(current[field]) === String(original[field])) {
				return undefined;
			}
			return this.#editableValue(field, current[field]);
		}
		#editableValue(field, value) {
			if (field === 'NAME') {
				if (!main_core.Type.isString(value)) {
					return null;
				}
				const name = value.trim();
				return [...name].length > 0 && [...name].length <= 255 ? name : null;
			}
			if (field === 'ACTIVE') {
				return value === 'Y' || value === 'N' ? value : null;
			}
			if (!main_core.Type.isString(value) && !main_core.Type.isNumber(value)) {
				return null;
			}
			const sort = String(value).trim();
			if (!/^-?\d+$/.test(sort)) {
				return null;
			}
			const number = Number(sort);
			return Number.isInteger(number) && number >= -2147483648 && number <= 2_147_483_647 ? number : null;
		}
		#selectedIds() {
			const values = this.#grid()?.getRows()?.getSelectedIds() ?? [];
			return [...new Set(values.map(Number).filter(id => this.#validId(id)))].sort((left, right) => left - right);
		}
		#forAll() {
			const grid = this.#grid();
			return grid?.getActionsPanel?.()?.getValues?.()?.[grid.getForAllKey()] === 'Y';
		}
		#syncEditAction() {
			const control = this.#grid()?.getActionsPanel?.()?.getPanel?.()?.querySelector('#grid_edit_button');
			if (control) {
				main_core.Dom.style(control, 'display', this.#forAll() ? 'none' : '');
			}
		}
		#busy() {
			return this.#disposed || this.#pending || this.#deleteConfirmation !== null || this.#batch?.isRequestRunning === true || this.#batch?.getState() === ui_stepprocessing.ProcessState.running || this.#batch?.getState() === ui_stepprocessing.ProcessState.canceling;
		}
		#guardGridInteraction(event) {
			if (!this.#inline && !this.#busy() || !(event.target instanceof Element)) {
				return;
			}
			const root = this.#grid()?.getContainer?.() ?? document.getElementById(this.#options.gridId);
			if (!root?.contains(event.target)) {
				return;
			}
			if (this.#inline && !this.#busy() && event.target.closest('.main-grid-editor, #grid_save_button_control, #grid_cancel_button_control')) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
		}
		#notify(error) {
			if (this.#disposed) {
				return;
			}
			const message = error instanceof Error ? error.message : String(error);
			ui_notification.Center.notify({
				content: main_core.Text.encode(message)
			});
		}
		#reload() {
			if (!this.#disposed) {
				this.#grid()?.reload();
			}
		}
		#grid() {
			return BX.Main.gridManager.getById(this.#options.gridId)?.instance;
		}
		#validId(id) {
			return main_core.Type.isNumber(id) && Number.isSafeInteger(id) && id > 0;
		}
	}

	exports.RequisitePresetList = RequisitePresetList;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.SidePanel, BX.UI.Notification, BX.UI, BX.UI.System, BX.UI.StepProcessing, BX.UI.System.Alert);
//# sourceMappingURL=requisite-preset-list.bundle.js.map
