/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_buttons, ui_system_dialog, ui_notification, ui_a11y, ui_stepprocessing) {
	'use strict';

	class VatGridApi {
		static controller = 'crm.v2.Tax.VatGrid';
		static async delete(id) {
			await main_core.ajax.runAction(`${VatGridApi.controller}.delete`, {
				method: 'POST',
				data: {
					id
				}
			});
		}
	}

	class Batch {
		#gridId;
		#text;
		#onFinish;
		#process = null;
		#confirmation = null;
		#token = '';
		#nextStepNo = 0;
		#finished = false;
		#lastResult = {};
		#cancelRequested = false;
		#destroyed = false;
		#dialogClosed = false;
		#prepared = false;
		constructor(gridId, text, onFinish) {
			this.#gridId = gridId;
			this.#text = text;
			this.#onFinish = onFinish;
		}
		confirmDelete(scope, ids) {
			if (this.#process || this.#confirmation || scope === 'selected' && ids.length === 0) {
				return;
			}
			const dialog = new ui_system_dialog.Dialog({
				title: this.#text.batchDeleteTitle,
				content: main_core.Tag.render`<div>${main_core.Text.encode(scope === 'all' ? this.#text.batchDeleteAllQuestion : this.#text.batchDeleteQuestion)}</div>`,
				hasOverlay: true,
				hasCloseButton: true,
				closeByEsc: true,
				closeByClickOutside: true,
				events: {
					onShow: () => {},
					onAfterShow: () => {},
					onHide: () => {
						this.#confirmation = null;
					},
					onAfterHide: () => {}
				},
				centerButtons: [new ui_buttons.Button({
					text: this.#text.delete,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						this.#confirmation = null;
						this.#start('delete', scope, ids);
						return {};
					}
				}), new ui_buttons.CancelButton({
					text: this.#text.cancel,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						this.#confirmation = null;
						return {};
					}
				})]
			});
			this.#confirmation = dialog;
			dialog.show();
		}
		startEdit(ids, fields) {
			if (this.#process || ids.length === 0) {
				return false;
			}
			this.#start('edit', 'selected', ids, fields);
			return true;
		}
		destroy() {
			this.#destroyed = true;
			this.#confirmation?.hide();
			this.#confirmation = null;
			const process = this.#process;
			if (process?.getState() === ui_stepprocessing.ProcessState.running) {
				process.stop();
			}
		}
		#start(kind, scope, ids, fields) {
			this.#token = main_core.Text.getRandom(32);
			this.#nextStepNo = 0;
			this.#finished = false;
			this.#lastResult = {};
			this.#cancelRequested = false;
			this.#dialogClosed = false;
			this.#prepared = false;
			const params = {
				gridId: this.#gridId,
				PROCESS_TOKEN: this.#token,
				kind,
				scope,
				stepNo: 0
			};
			if (scope === 'selected') {
				params.ids = ids;
			}
			if (kind === 'edit') {
				params.FIELDS = fields;
			}
			const options = {
				id: `crm_vat_grid_${main_core.Text.getRandom()}`,
				controller: VatGridApi.controller,
				method: 'POST',
				params,
				messages: {
					DialogTitle: kind === 'edit' ? this.#text.batchEditTitle : this.#text.batchDeleteProcessTitle,
					DialogSummary: this.#text.batchPreparing
				},
				showButtons: {
					start: false,
					stop: true,
					close: true
				},
				queue: [{
					action: 'prepare',
					title: this.#text.batchPreparing,
					progressBarTitle: this.#text.batchProgress,
					method: 'POST',
					handlers: {
						RequestStart: this.#requestStart,
						StepCompleted: this.#stepCompleted
					}
				}],
				handlers: {
					StateChanged: this.#stateChanged,
					dialogClosed: () => {
						this.#dialogClosed = true;
						if (process.getState() === ui_stepprocessing.ProcessState.running) {
							process.stop();
							return;
						}
						if (process.getState() === ui_stepprocessing.ProcessState.canceling) {
							return;
						}
						if (this.#process === process) {
							this.#process = null;
						}
					}
				}
			};
			const ProcessClass = ui_stepprocessing.Process;
			const process = new ProcessClass(options);
			this.#process = process;
			const stockStop = process.stop.bind(process);
			process.stop = () => {
				if (process.getState() === ui_stepprocessing.ProcessState.running) {
					this.#cancelRequested = true;
					this.#clearPrepareParams(process);
					process.setParam('PROCESS_TOKEN', this.#token);
					process.setParam('stepNo', this.#nextStepNo);
					const currentStep = process.currentStep;
					stockStop();
					process.currentStep = currentStep;
				}
				return process;
			};
			process.showDialog();
			process.start();
		}
		#requestStart = formData => {
			formData.set('PROCESS_TOKEN', this.#token);
			formData.set('stepNo', String(this.#nextStepNo));
			this.#process?.setParam('PROCESS_TOKEN', this.#token);
			this.#process?.setParam('stepNo', this.#nextStepNo);
		};
		#stepCompleted = (_status, result) => {
			this.#lastResult = result;
			if (!this.#prepared) {
				this.#prepared = true;
				if (this.#process) {
					this.#clearPrepareParams(this.#process);
				}
			}
			if (Number.isSafeInteger(result.nextStepNo) && result.nextStepNo > 0) {
				this.#nextStepNo = result.nextStepNo;
				this.#process?.setParam('stepNo', this.#nextStepNo);
			}
		};
		#clearPrepareParams(process) {
			const params = process.getParams();
			delete params.ids;
			delete params.FIELDS;
			delete params.kind;
			delete params.scope;
		}
		#stateChanged = (state, result = {}) => {
			if (state === ui_stepprocessing.ProcessState.completed || state === ui_stepprocessing.ProcessState.stopped || state === ui_stepprocessing.ProcessState.error) {
				if (state === ui_stepprocessing.ProcessState.completed && !this.#dialogClosed && !this.#destroyed) {
					this.#showResult(this.#lastResult.STATUS ? this.#lastResult : result);
				}
				if (!this.#finished && !this.#destroyed) {
					this.#finished = true;
					this.#onFinish();
				}
				if (this.#dialogClosed && this.#process) {
					this.#process = null;
				}
			}
		};
		#showResult(result) {
			const formatter = new Intl.NumberFormat(document.documentElement.lang || undefined);
			const counts = this.#text.batchResult.replace('#SUCCESSFUL_ITEMS#', result.FORMATTED_SUCCESSFUL_ITEMS ?? formatter.format(result.SUCCESSFUL_ITEMS ?? 0)).replace('#FAILED_ITEMS#', result.FORMATTED_FAILED_ITEMS ?? formatter.format(result.FAILED_ITEMS ?? 0));
			const summary = this.#cancelRequested && main_core.Type.isString(result.SUMMARY) ? result.SUMMARY : counts;
			const errors = Array.isArray(result.ITEM_ERRORS) ? result.ITEM_ERRORS.slice(0, 10) : [];
			if (errors.length > 0) {
				const lines = errors.map(({
					id,
					message
				}) => main_core.Text.encode(`${id}: ${message}`));
				this.#process?.getDialog().setError(`${main_core.Text.encode(summary)}<br>${lines.join('<br>')}`, true);
				ui_a11y.LiveAnnouncer.announce(`${summary}. ${errors[0].id}: ${errors[0].message}`, 'assertive');
			} else {
				this.#process?.getDialog().setSummary(summary);
				ui_a11y.LiveAnnouncer.announce(summary);
			}
		}
	}

	class InlineSave {
		#gridId;
		#start;
		#getSelectedIds;
		#isAllSelected;
		#onIntercept;
		#onInvalid;
		constructor(gridId, start, getSelectedIds, isAllSelected, onIntercept, onInvalid) {
			this.#gridId = gridId;
			this.#start = start;
			this.#getSelectedIds = getSelectedIds;
			this.#isAllSelected = isAllSelected;
			this.#onIntercept = onIntercept;
			this.#onInvalid = onInvalid;
			BX.addCustomEvent(window, 'Grid::beforeRequest', this.#onBeforeRequest);
		}
		destroy() {
			BX.removeCustomEvent(window, 'Grid::beforeRequest', this.#onBeforeRequest);
		}
		#onBeforeRequest = (_gridData, args) => {
			if (args?.gridId !== this.#gridId || !args.data) {
				return;
			}
			const data = args.data;
			const rawFields = data.FIELDS;
			if (data[`action_button_${this.#gridId}`] !== 'edit' || !main_core.Type.isPlainObject(rawFields)) {
				return;
			}
			const selected = Array.isArray(data.ID) ? data.ID : this.#getSelectedIds();
			const ids = [...new Set(selected.map(value => Number(value)))].filter(id => Number.isSafeInteger(id) && id > 0);
			const fields = Object.create(null);
			for (const id of ids) {
				const value = rawFields[String(id)];
				if (main_core.Type.isPlainObject(value)) {
					fields[String(id)] = {
						...value
					};
				}
			}
			args.cancelRequest = true;
			this.#onIntercept();
			if (this.#isAllSelected()) {
				this.#onInvalid('all');
				return;
			}
			if (ids.length > 0 && Object.keys(fields).length === ids.length) {
				try {
					if (this.#start(ids, fields)) {
						return;
					}
				} catch {
				}
			}
			this.#onInvalid('invalid');
		};
	}

	class VatGrid {
		static #instance = null;
		#options;
		#text = {
			deleteTitle: main_core.Loc.getMessage('CRM_VAT_GRID_DELETE_TITLE') ?? '',
			deleteQuestion: main_core.Loc.getMessage('CRM_VAT_GRID_DELETE_QUESTION') ?? '',
			delete: main_core.Loc.getMessage('CRM_VAT_GRID_DELETE_BUTTON') ?? '',
			cancel: main_core.Loc.getMessage('CRM_VAT_GRID_CANCEL') ?? '',
			error: main_core.Loc.getMessage('CRM_VAT_GRID_ERROR') ?? '',
			batchDeleteTitle: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_TITLE') ?? '',
			batchDeleteProcessTitle: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_PROCESS_TITLE') ?? '',
			batchDeleteQuestion: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_QUESTION') ?? '',
			batchDeleteAllQuestion: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_DELETE_ALL_QUESTION') ?? '',
			batchEditTitle: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_EDIT_TITLE') ?? '',
			batchPreparing: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_PREPARING') ?? '',
			batchProgress: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_PROGRESS_TITLE') ?? '',
			batchResult: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_RESULT') ?? '',
			batchError: main_core.Loc.getMessage('CRM_VAT_GRID_BATCH_ERROR_TITLE') ?? '',
			editAllForbidden: main_core.Loc.getMessage('CRM_VAT_GRID_EDIT_ALL_FORBIDDEN') ?? ''
		};
		#batch;
		#inlineSave;
		#editButtonDisplay = new WeakMap();
		constructor(options) {
			this.#options = options;
			this.#batch = new Batch(options.gridId, this.#text, () => this.#finishBatch());
			this.#inlineSave = new InlineSave(options.gridId, (ids, fields) => this.#batch.startEdit(ids, fields), () => this.#getSelectedIds(), () => this.#isAllSelected(), () => BX.Main.gridManager.getInstanceById(options.gridId)?.tableUnfade?.(), reason => this.#invalidInline(reason));
			BX.addCustomEvent(window, 'Grid::allRowsSelected', this.#syncEditButton);
			BX.addCustomEvent(window, 'Grid::allRowsUnselected', this.#syncEditButton);
			BX.addCustomEvent(window, 'Grid::updated', this.#syncEditButton);
			BX.addCustomEvent(window, 'Grid::resize', this.#limitNameLength);
			this.#syncEditButton();
			main_core.Event.bind(window, 'unload', this.#destroy);
		}
		static create(options) {
			VatGrid.#instance?.destroy();
			VatGrid.#instance = new VatGrid(options);
			return VatGrid.#instance;
		}
		static confirmDelete(id) {
			if (Number.isInteger(id) && id > 0) {
				const instance = VatGrid.#instance;
				if (instance) {
					instance.#confirmDelete(id);
				}
			}
		}
		static confirmBatchDelete() {
			const instance = VatGrid.#instance;
			if (instance) {
				instance.#confirmBatchDelete();
			}
		}
		destroy() {
			main_core.Event.unbind(window, 'unload', this.#destroy);
			BX.removeCustomEvent(window, 'Grid::allRowsSelected', this.#syncEditButton);
			BX.removeCustomEvent(window, 'Grid::allRowsUnselected', this.#syncEditButton);
			BX.removeCustomEvent(window, 'Grid::updated', this.#syncEditButton);
			BX.removeCustomEvent(window, 'Grid::resize', this.#limitNameLength);
			this.#inlineSave.destroy();
			this.#batch.destroy();
			if (VatGrid.#instance === this) {
				VatGrid.#instance = null;
			}
		}
		#destroy = () => {
			this.destroy();
		};
		#confirmBatchDelete() {
			const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
			if (!grid) {
				return;
			}
			const all = this.#isAllSelected();
			const ids = this.#getSelectedIds().map(value => Number(value)).filter(id => Number.isSafeInteger(id) && id > 0);
			this.#batch.confirmDelete(all ? 'all' : 'selected', ids);
		}
		#getSelectedIds() {
			return BX.Main.gridManager.getInstanceById(this.#options.gridId)?.getRows()?.getSelectedIds() ?? [];
		}
		#isAllSelected() {
			return BX.Main.gridManager.getInstanceById(this.#options.gridId)?.getActionsPanel()?.getForAllCheckbox()?.checked === true;
		}
		#syncEditButton = () => {
			const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
			const editButton = grid?.getActionsPanel()?.getPanel()?.querySelector('#grid_edit_button');
			if (!editButton) {
				return;
			}
			if (this.#isAllSelected()) {
				if (!this.#editButtonDisplay.has(editButton)) {
					this.#editButtonDisplay.set(editButton, editButton.style.display);
				}
				main_core.Dom.style(editButton, {
					display: 'none'
				});
			} else if (this.#editButtonDisplay.has(editButton)) {
				main_core.Dom.style(editButton, {
					display: this.#editButtonDisplay.get(editButton) ?? ''
				});
				this.#editButtonDisplay.delete(editButton);
			}
		};
		#limitNameLength = grid => {
			if (grid?.getId() !== this.#options.gridId) {
				return;
			}
			for (const input of grid.getContainer().querySelectorAll('.main-grid-row-edit input[name="NAME"]')) {
				if (input.maxLength !== 50) {
					input.maxLength = 50;
				}
			}
		};
		#finishBatch() {
			const grid = BX.Main.gridManager.getInstanceById(this.#options.gridId);
			grid?.editSelectedCancel?.();
			grid?.reload();
		}
		#invalidInline(reason) {
			BX.UI.Notification.Center.notify({
				content: reason === 'all' ? this.#text.editAllForbidden : this.#text.batchError,
				autoHide: true,
				autoHideDelay: 3000
			});
			this.#finishBatch();
		}
		#confirmDelete(id) {
			const dialog = new ui_system_dialog.Dialog({
				title: this.#text.deleteTitle,
				content: main_core.Tag.render`<div>${main_core.Text.encode(this.#text.deleteQuestion)}</div>`,
				hasOverlay: true,
				hasCloseButton: true,
				closeByEsc: true,
				closeByClickOutside: true,
				centerButtons: [new ui_buttons.Button({
					text: this.#text.delete,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: async () => {
						dialog.hide();
						try {
							await VatGridApi.delete(id);
							BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();
						} catch {
							BX.UI.Notification.Center.notify({
								content: this.#text.error,
								autoHide: true,
								autoHideDelay: 3000
							});
						}
						return {};
					}
				}), new ui_buttons.CancelButton({
					text: this.#text.cancel,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						return {};
					}
				})]
			});
			dialog.show();
		}
	}

	exports.VatGrid = VatGrid;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.UI, BX.UI.System, BX.UI.Notification, BX.UI.Accessibility, BX.UI.StepProcessing);
//# sourceMappingURL=vat-grid.bundle.js.map
