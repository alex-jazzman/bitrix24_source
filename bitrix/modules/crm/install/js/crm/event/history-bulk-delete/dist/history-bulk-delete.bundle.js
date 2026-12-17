/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_core_events, ui_buttons) {
	'use strict';

	async function loadDialogUi() {
		const extensions = await Promise.all([main_core.Runtime.loadExtension('ui.system.dialog'), main_core.Runtime.loadExtension('main.popup'), main_core.Runtime.loadExtension('ui.a11y'), main_core.Runtime.loadExtension('ui.buttons'), main_core.Runtime.loadExtension('ui.system.typography')]);
		return Object.assign({}, ...extensions);
	}
	function message(key, replacements) {
		return main_core.Loc.getMessage(key, replacements) ?? '';
	}
	function createHistoryDialog(options, ui) {
		let container = null;
		let trap = null;
		let shown = false;
		const nativeTrap = ui.Popup.shouldUseFocusTrapByDefault();
		const dialog = new ui.Dialog({
			title: options.title,
			content: options.content,
			leftButtons: options.buttons ?? [],
			centerButtons: options.centerButtons ?? [],
			hasCloseButton: options.hasCloseButton ?? false,
			hasOverlay: true,
			closeByClickOutside: options.closeByClickOutside ?? false,
			closeByEsc: options.closeByEsc ?? true,
			background: options.background
		});
		dialog.subscribe('onShow', () => {
			container = options.content.closest('[role="dialog"]');
			main_core.Dom.attr(container, 'aria-label', options.title);
		});
		dialog.subscribe('onAfterShow', () => {
			if (!nativeTrap && container) {
				trap = new ui.FocusTrap(container, {
					initialFocus: ['[data-autofocus]', 'container'],
					restoreFocus: true,
					isolateOutside: true
				});
				trap.activate();
			}
		});
		dialog.subscribe('onHide', () => {
			shown = false;
			trap?.destroy();
			trap = null;
			options.onClose?.();
		});
		return {
			show: () => {
				shown = true;
				dialog.show();
			},
			hide: () => {
				if (shown) {
					dialog.hide();
				}
			},
			getContainer: () => container
		};
	}
	class Confirmation {
		#dialog = null;
		#revision = 0;
		async showConfirmation(scope, onConfirm, onCancel) {
			this.hide();
			const revision = this.#revision;
			if (scope.count === 0) {
				onCancel();
				return;
			}
			const ui = await loadDialogUi();
			if (revision !== this.#revision) {
				return;
			}
			let settled = false;
			const content = main_core.Tag.render`<div data-testid="crm-history-bulk-delete-confirmation"></div>`;
			if (scope.mode === 'filter') {
				main_core.Dom.append(ui.Text.render(message('CRM_EVENT_BULK_SCOPE_FILTER'), {
					tag: 'p',
					size: 'md'
				}), content);
			}
			main_core.Dom.append(ui.Text.render(message('CRM_EVENT_BULK_SCOPE_SELECTED', {
				'#COUNT#': String(scope.count)
			}), {
				tag: 'p',
				size: 'md'
			}), content);
			main_core.Dom.append(ui.Text.render(message('CRM_EVENT_BULK_PROTECTED'), {
				tag: 'p',
				size: 'md'
			}), content);
			const dialog = createHistoryDialog({
				title: message('CRM_EVENT_BULK_CONFIRM_ARIA'),
				content,
				hasCloseButton: true,
				closeByClickOutside: true,
				background: ui.DialogBackground.vibrant,
				centerButtons: [new ui.Button({
					text: message('CRM_EVENT_BULK_CONFIRM'),
					useAirDesign: true,
					collapsedIcon: '',
					style: ui.AirButtonStyle.FILLED_ALERT,
					size: ui.ButtonSize.LARGE,
					dataset: {
						testid: 'crm-history-bulk-delete-confirm'
					},
					onclick: () => {
						if (!settled) {
							settled = true;
							dialog.hide();
							onConfirm();
						}
						return true;
					}
				}), new ui.CancelButton({
					text: message('CRM_EVENT_BULK_CANCEL'),
					useAirDesign: true,
					collapsedIcon: '',
					style: ui.AirButtonStyle.OUTLINE,
					size: ui.ButtonSize.LARGE,
					props: {
						'data-autofocus': 'true'
					},
					onclick: () => {
						dialog.hide();
						return true;
					}
				})],
				onClose: () => {
					if (!settled) {
						settled = true;
						onCancel();
					}
				}
			}, ui);
			this.#dialog = dialog;
			dialog.show();
			main_core.Dom.attr(dialog.getContainer()?.querySelector('.ui-system-dialog__header-close-btn'), {
				'aria-label': message('CRM_EVENT_BULK_CANCEL')
			});
		}
		getContainer() {
			return this.#dialog?.getContainer() ?? null;
		}
		hide() {
			this.#revision++;
			this.#dialog?.hide();
			this.#dialog = null;
		}
	}

	class HistoryBulkDeleteApplication {
		#grid;
		#feature;
		#confirmation = new Confirmation();
		#result;
		#unsubscribe;
		#active = true;
		#revision = 0;
		#ui = Promise.resolve();
		#request = Promise.resolve();
		#reloading = false;
		#uiFailed = false;
		#confirming = false;
		#filterLocked = false;
		#filterInertState = null;
		#allPagesDisabledState = null;
		constructor(grid, feature, result) {
			this.#grid = grid;
			this.#feature = feature;
			this.#result = result;
			this.#unsubscribe = feature.subscribe(this.#onSnapshot);
			main_core.Event.bind(grid.getContainer(), 'change', this.#onSelectionChange);
			main_core.Event.bind(grid.getContainer(), 'click', this.#onSelectionChange);
			main_core.Event.bind(grid.getContainer(), 'click', this.#guardSelection, true);
			main_core.Event.bind(grid.getContainer(), 'keydown', this.#guardSelection, true);
			main_core_events.EventEmitter.subscribe('Grid::confirmDialogApply', this.#onConfirmDialogApply);
			main_core_events.EventEmitter.subscribe('Grid::confirmDialogCancel', this.#onConfirmDialogCancel);
			this.#updateControls();
		}
		async apply() {
			if (!this.#active || this.isRunning() || this.#confirming) {
				return;
			}
			const allPages = this.#allPages();
			const ids = this.#grid.getRows().getSelectedIds().map(Number);
			if (this.#grid.getRows().getBodyChild().length === 0 || !allPages && ids.length === 0) {
				return;
			}
			const revision = this.#revision;
			this.#uiFailed = false;
			this.#confirming = true;
			try {
				const scope = await this.#feature.prepareSelection(allPages ? 'filter' : 'explicit', allPages ? undefined : ids);
				if (!this.#active || revision !== this.#revision) {
					return;
				}
				await this.#enqueue(async () => {
					await this.#confirmation.showConfirmation(scope, () => {
						if (this.#active && revision === this.#revision && !this.#uiFailed) {
							this.#confirming = false;
							this.#request = this.#feature.confirm();
						}
					}, () => {
						this.#confirming = false;
						this.#feature.cancel();
					});
				});
			} catch {
				this.#confirming = false;
			}
		}
		isRunning() {
			const snapshot = this.#feature.getSnapshot();
			return snapshot.state === 'running' || snapshot.canRetry;
		}
		isReloading() {
			return this.#reloading;
		}
		async whenIdle() {
			await this.#request;
			await this.#ui;
		}
		destroy(clearSelection = true) {
			this.#active = false;
			this.#revision++;
			this.#unsubscribe();
			main_core.Event.unbind(this.#grid.getContainer(), 'change', this.#onSelectionChange);
			main_core.Event.unbind(this.#grid.getContainer(), 'click', this.#onSelectionChange);
			main_core.Event.unbind(this.#grid.getContainer(), 'click', this.#guardSelection, true);
			main_core.Event.unbind(this.#grid.getContainer(), 'keydown', this.#guardSelection, true);
			main_core_events.EventEmitter.unsubscribe('Grid::confirmDialogApply', this.#onConfirmDialogApply);
			main_core_events.EventEmitter.unsubscribe('Grid::confirmDialogCancel', this.#onConfirmDialogCancel);
			this.#confirmation.hide();
			this.#feature.invalidate();
			this.#setFilterLocked(false);
			this.#setAllPagesLocked(false);
			if (!clearSelection) {
				return;
			}
			this.#grid.getRows().unselectAll();
			this.#grid.disableForAllCounter();
			this.#grid.adjustCheckAllCheckboxes();
			this.#grid.updateCounterSelected();
			const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
			if (allPages) {
				allPages.checked = false;
			}
		}
		#allPages() {
			return this.#grid.getActionsPanel().getForAllCheckbox()?.checked === true;
		}
		#invalidate() {
			this.#revision++;
			this.#confirming = false;
			this.#confirmation.hide();
			this.#feature.invalidate();
		}
		#onSelectionChange = event => {
			const target = event.target;
			const rowCheckbox = target.closest('td.main-grid-cell-checkbox, th.main-grid-cell-checkbox');
			if (rowCheckbox || target.matches('input[type="checkbox"]')) {
				this.#invalidate();
				const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
				if (allPages && target !== allPages) {
					allPages.checked = false;
					this.#grid.disableForAllCounter();
				}
				this.#updateControls();
			}
		};
		#onConfirmDialogApply = event => {
			const [button] = event.getData();
			if (button?.getId?.() !== `${this.#grid.getId()}-confirm-dialog-apply-button`) {
				return;
			}
			const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
			const allPagesCounter = this.#grid.getContainer().querySelector('.main-grid-panel-counter-for-all-enable');
			if (allPagesCounter && allPages) {
				allPages.checked = true;
			}
			this.#updateControls();
		};
		#onConfirmDialogCancel = event => {
			const [button] = event.getData();
			if (button?.getId?.() === `${this.#grid.getId()}-confirm-dialog-cancel-button`) {
				this.#updateControls();
			}
		};
		#guardSelection = event => {
			const target = event.target;
			const selection = target.closest('tr.main-grid-row-body, td.main-grid-cell-checkbox, th.main-grid-cell-checkbox, .main-grid-panel-wrap');
			const action = target.closest('[role="button"], button');
			const disabledAction = action?.closest('.main-grid-action-panel') && (action.getAttribute('aria-disabled') === 'true' || action.hasAttribute('disabled') || this.#grid.getRows().getBodyChild().length === 0 || !this.#allPages() && this.#grid.getRows().getSelectedIds().length === 0);
			const activation = event.type === 'click' || ['Enter', ' ', 'Spacebar', 'ArrowDown', 'ArrowUp'].includes(event.key);
			if (this.isRunning() && selection || activation && disabledAction) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};
		#updateControls() {
			const isRunning = this.isRunning();
			main_core.Dom.attr(this.#grid.getContainer(), 'aria-busy', String(isRunning));
			this.#setFilterLocked(isRunning);
			this.#setAllPagesLocked(isRunning);
			if (!isRunning && this.#grid.getRows().getBodyChild().length > 0 && (this.#allPages() || this.#grid.getRows().getSelectedIds().length > 0)) {
				this.#grid.enableActionsPanel();
			} else {
				this.#grid.disableActionsPanel();
			}
		}
		#setAllPagesLocked(locked) {
			const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
			if (!allPages) {
				return;
			}
			if (locked && this.#allPagesDisabledState === null) {
				this.#allPagesDisabledState = allPages.disabled;
				allPages.disabled = true;
			} else if (!locked && this.#allPagesDisabledState !== null) {
				allPages.disabled = this.#allPagesDisabledState;
				this.#allPagesDisabledState = null;
			}
		}
		#setFilterLocked(locked) {
			if (locked === this.#filterLocked) {
				return;
			}
			const filter = document.getElementById(`${this.#grid.getId()}_search_container`);
			if (!filter) {
				return;
			}
			this.#filterLocked = locked;
			if (locked) {
				this.#filterInertState = filter.hasAttribute('inert');
				filter.setAttribute('inert', '');
				main_core.Dom.addClass(filter, 'main-ui-disable');
			} else {
				filter.toggleAttribute('inert', this.#filterInertState === true);
				this.#filterInertState = null;
				main_core.Dom.removeClass(filter, 'main-ui-disable');
			}
		}
		#onSnapshot = snapshot => {
			this.#updateControls();
			if (snapshot.state === 'running') {
				void this.#enqueue(() => this.#result.render(snapshot, undefined, () => this.#feature.cancel()));
			} else if (snapshot.state === 'completed' || snapshot.state === 'failed' || snapshot.state === 'cancelled') {
				void this.#enqueue(async () => {
					this.#confirmation.hide();
					await this.#result.render(snapshot, snapshot.canRetry ? () => {
						this.#request = this.#feature.retry();
					} : undefined);
					if (this.#active && snapshot.progress && !snapshot.canRetry) {
						this.#reloadWithCurrentFilter();
					}
				});
			}
		};
		#enqueue(show) {
			const revision = this.#revision;
			this.#ui = this.#ui.then(async () => {
				if (this.#active && revision === this.#revision && !this.#uiFailed) {
					await show();
				}
			}).catch(async () => {
				if (this.#active && revision === this.#revision) {
					this.#uiFailed = true;
					this.#confirming = false;
					this.#confirmation.hide();
					const snapshot = this.#feature.getSnapshot();
					this.#feature.cancel();
					await this.#result.render({
						...snapshot,
						state: 'failed',
						errorCode: 'OPERATION_FAILED',
						canRetry: false
					});
					if (snapshot.progress && snapshot.state !== 'running' && !snapshot.canRetry) {
						this.#reloadWithCurrentFilter();
					}
				}
			});
			return this.#ui;
		}
		#reloadWithCurrentFilter() {
			if (!this.#reloading) {
				this.#reloading = true;
				this.#grid.getRows().unselectAll();
				this.#grid.reloadTable('GET', {});
			}
		}
	}

	const REASON_KEYS = {
		NO_LONGER_VISIBLE: 'CRM_EVENT_BULK_REASON_NO_LONGER_VISIBLE',
		ALREADY_REMOVED: 'CRM_EVENT_BULK_REASON_ALREADY_REMOVED',
		DELETE_DENIED: 'CRM_EVENT_BULK_REASON_DELETE_DENIED',
		DELETE_FAILED: 'CRM_EVENT_BULK_REASON_DELETE_FAILED'
	};
	class Result {
		#container;
		#processPanel = null;
		#summaryPanel = null;
		#fullSuccess = false;
		#revision = 0;
		constructor(container) {
			this.#container = container;
			this.#container.dataset.testid = 'crm-history-bulk-delete-panel';
			this.#container.setAttribute('role', 'group');
			this.#container.setAttribute('aria-label', message('CRM_EVENT_BULK_PANEL_ARIA'));
		}
		async render(snapshot, onRetry, onCancel) {
			const revision = ++this.#revision;
			if (snapshot.state === 'running') {
				await this.#showProgress(snapshot.scope?.count ?? 0, snapshot.progress, revision, onCancel);
				return;
			}
			if (snapshot.state === 'completed' || snapshot.state === 'failed' || snapshot.state === 'cancelled') {
				await this.#showResult(snapshot, onRetry, revision);
			}
		}
		getContainer() {
			return this.#container;
		}
		isFullSuccess() {
			return this.#fullSuccess;
		}
		hide() {
			this.#revision++;
			this.#clearPanels();
			main_core.Dom.clean(this.#container);
			this.#container.hidden = true;
		}
		destroy() {
			this.hide();
		}
		async #showProgress(total, progress, revision, onCancel) {
			const {
				ProcessPanel,
				ProcessState
			} = await this.#loadAutorunUi();
			if (revision !== this.#revision) {
				return;
			}
			this.#container.hidden = false;
			this.#fullSuccess = false;
			const manager = {
				stop: () => {
					const cancel = this.#container.querySelector('.crm-view-progress-link');
					if (cancel?.getAttribute('aria-disabled') === 'true') {
						return;
					}
					cancel?.setAttribute('aria-disabled', 'true');
					onCancel?.();
				},
				getState: () => ProcessState.running,
				getProcessedItemCount: () => progress?.processed ?? 0,
				getTotalItemCount: () => total
			};
			if (this.#processPanel) {
				this.#processPanel.setManager(manager);
			} else {
				this.#clearPanels();
				main_core.Dom.clean(this.#container);
				this.#processPanel = new ProcessPanel(`${this.#container.id}-process`, {
					container: this.#container,
					manager,
					title: message('CRM_EVENT_BULK_PANEL_TITLE'),
					stateTemplate: message('CRM_EVENT_BULK_PANEL_STATE'),
					enableCancellation: Boolean(onCancel)
				});
				this.#processPanel.layout();
				const state = this.#container.querySelector('.crm-view-progress-steps');
				if (state) {
					main_core.Dom.remove(state);
				}
				const cancel = this.#container.querySelector('.crm-view-progress-link');
				if (cancel) {
					cancel.dataset.testid = 'crm-history-bulk-delete-cancel';
					cancel.textContent = message('CRM_EVENT_BULK_CANCEL');
				}
				const live = main_core.Tag.render`
				<span class="crm-history-bulk-delete-live" aria-live="polite" aria-atomic="true"
					data-testid="crm-history-bulk-delete-status"></span>
			`;
				const info = this.#container.querySelector('.crm-view-progress-info');
				info?.append(document.createTextNode(' '));
				main_core.Dom.append(live, info);
			}
			this.#processPanel.onManagerStateChange();
			const live = this.#container.querySelector('.crm-history-bulk-delete-live');
			if (live) {
				live.textContent = this.#formatCounters('CRM_EVENT_BULK_PROGRESS_ARIA', progress, total);
			}
		}
		async #showResult(snapshot, onRetry, revision) {
			const {
				SummaryPanel
			} = await this.#loadAutorunUi();
			if (revision !== this.#revision) {
				return;
			}
			this.#clearPanels();
			main_core.Dom.clean(this.#container);
			this.#container.hidden = false;
			const progress = snapshot.progress ?? this.#emptyProgress();
			const hasExactCounters = progress.uncertain !== true;
			this.#fullSuccess = snapshot.state === 'completed' && progress.done && !progress.uncertain && progress.skipped === 0 && progress.failed === 0;
			this.#summaryPanel = SummaryPanel.create(`${this.#container.id}-summary`, {
				container: this.#container,
				data: {
					succeededCount: hasExactCounters ? progress.deleted : 0,
					failedCount: hasExactCounters ? progress.failed : 0,
					errors: []
				},
				messages: {
					summaryCaption: message(snapshot.state === 'cancelled' ? 'CRM_EVENT_BULK_CANCELLED' : this.#fullSuccess ? 'CRM_EVENT_BULK_SUMMARY_CAPTION' : 'CRM_EVENT_BULK_PARTIAL'),
					summarySucceeded: message('CRM_EVENT_BULK_SUMMARY_SUCCEEDED'),
					summaryFailed: message('CRM_EVENT_BULK_SUMMARY_FAILED')
				},
				numberSubstitution: '#number#',
				displayTimeout: 0
			});
			this.#summaryPanel.layout();
			const info = this.#container.querySelector('.crm-view-progress-info');
			if (!info) {
				return;
			}
			info.setAttribute('aria-live', 'polite');
			info.setAttribute('aria-atomic', 'true');
			info.dataset.testid = 'crm-history-bulk-delete-status';
			info.dataset.outcome = snapshot.state === 'cancelled' ? 'cancelled' : this.#fullSuccess ? 'success' : 'partial';
			if (hasExactCounters) {
				this.#decorateSummary(info, progress, snapshot.state === 'cancelled');
			}
			this.#appendStatusError(info, snapshot, progress);
			await this.#appendRetry(info, snapshot, onRetry, revision);
		}
		#decorateSummary(info, progress, cancelled) {
			const summaryCounters = [...info.querySelectorAll('.crm-view-progress-text, .crm-view-progress-text-button')];
			let summaryIndex = 0;
			if (progress.deleted > 0) {
				summaryCounters[summaryIndex++].dataset.testid = 'crm-history-bulk-delete-deleted';
			} else {
				this.#appendCounter(info, 'crm-history-bulk-delete-deleted', 'CRM_EVENT_BULK_SUMMARY_SUCCEEDED', {
					'#number#': '0'
				});
			}
			if (progress.failed > 0) {
				summaryCounters[summaryIndex++].dataset.testid = 'crm-history-bulk-delete-failed';
			} else {
				this.#appendCounter(info, 'crm-history-bulk-delete-failed', 'CRM_EVENT_BULK_SUMMARY_FAILED', {
					'#number#': '0'
				});
			}
			this.#appendCounter(info, 'crm-history-bulk-delete-skipped', 'CRM_EVENT_BULK_SUMMARY_SKIPPED', {
				'#SKIPPED#': String(progress.skipped)
			});
			for (const reason of progress.reasons) {
				const key = REASON_KEYS[reason.code];
				if (key) {
					this.#appendCounter(info, `crm-history-bulk-delete-reason-${reason.code.toLowerCase().replaceAll('_', '-')}`, key, {
						'#COUNT#': String(reason.count)
					});
				}
			}
			if (cancelled) {
				this.#appendCounter(info, 'crm-history-bulk-delete-processed', 'CRM_EVENT_BULK_SUMMARY_PROCESSED', {
					'#PROCESSED#': String(progress.processed)
				});
			}
		}
		#appendStatusError(info, snapshot, progress) {
			if (snapshot.errorCode || progress.uncertain) {
				const error = main_core.Tag.render`<span class="crm-view-progress-text"></span>`;
				error.textContent = message(snapshot.state === 'cancelled' && progress.uncertain ? 'CRM_EVENT_BULK_UNCERTAIN' : this.#errorMessageKey(snapshot.errorCode, progress.uncertain === true));
				main_core.Dom.append(error, info);
			}
		}
		#errorMessageKey(errorCode, uncertain) {
			if (errorCode === 'NETWORK_ERROR') {
				return 'CRM_EVENT_BULK_NETWORK_ERROR';
			}
			if (errorCode === 'CONTEXT_EXPIRED' || errorCode === 'INVALID_CONTEXT') {
				return 'CRM_EVENT_BULK_EXPIRED';
			}
			if (errorCode === 'EMPTY_SELECTION') {
				return 'CRM_EVENT_BULK_EMPTY';
			}
			return uncertain ? 'CRM_EVENT_BULK_UNCERTAIN' : 'CRM_EVENT_BULK_ERROR';
		}
		async #appendRetry(info, snapshot, onRetry, revision) {
			if (snapshot.errorCode !== 'NETWORK_ERROR' || !snapshot.canRetry || !onRetry) {
				return;
			}
			if (revision !== this.#revision) {
				return;
			}
			const button = new ui_buttons.Button({
				text: message('CRM_EVENT_BULK_RETRY'),
				useAirDesign: true,
				collapsedIcon: '',
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.MEDIUM,
				onclick: () => {
					onRetry();
					return true;
				}
			});
			main_core.Dom.append(button.getContainer(), info);
		}
		#appendCounter(container, testId, key, replacements) {
			const node = main_core.Tag.render`<span class="crm-view-progress-text"></span>`;
			node.dataset.testid = testId;
			node.textContent = message(key, replacements);
			main_core.Dom.append(node, container);
		}
		#clearPanels() {
			this.#processPanel?.clearLayout();
			this.#processPanel?.setManager(null);
			this.#processPanel = null;
			this.#summaryPanel?.clearLayout();
			this.#summaryPanel = null;
		}
		#emptyProgress() {
			return {
				operationRef: '',
				state: 'failed',
				done: true,
				processed: 0,
				deleted: 0,
				skipped: 0,
				failed: 0,
				reasons: []
			};
		}
		#formatCounters(key, progress, total) {
			return message(key, {
				'#PROCESSED#': String(progress?.processed ?? 0),
				'#TOTAL#': String(total),
				'#DELETED#': String(progress?.deleted ?? 0),
				'#SKIPPED#': String(progress?.skipped ?? 0),
				'#FAILED#': String(progress?.failed ?? 0)
			});
		}
		async #loadAutorunUi() {
			return await main_core.Runtime.loadExtension('crm.autorun');
		}
	}

	const ERROR_CODES = new Set(['ACCESS_DENIED', 'INVALID_SESSID', 'INVALID_METHOD', 'INVALID_CONTEXT', 'INVALID_SELECTION', 'EMPTY_SELECTION', 'CONTEXT_EXPIRED', 'BUSY', 'INVALID_STEP', 'OPERATION_FAILED']);
	const REASON_CODES = new Set(['PROTECTED', 'NO_LONGER_VISIBLE', 'ALREADY_REMOVED', 'DELETE_DENIED', 'DELETE_FAILED']);
	class BulkDeleteError extends Error {
		code;
		errors;
		constructor(code, errors = [{
			code
		}]) {
			super(code);
			this.name = 'BulkDeleteError';
			this.code = code;
			this.errors = errors;
		}
	}
	function requireRef(value) {
		if (!main_core.Type.isStringFilled(value) || value.trim().length === 0) {
			throw new BulkDeleteError('INVALID_CONTEXT');
		}
		return value;
	}
	function requireObject(value) {
		if (!main_core.Type.isPlainObject(value)) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		return value;
	}
	function mapRef(value) {
		if (!main_core.Type.isStringFilled(value) || value.trim().length === 0) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		return value;
	}
	function mapCount(value) {
		if (!main_core.Type.isInteger(value) || !Number.isSafeInteger(value) || value < 0) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		return value;
	}
	function mapEnvelope(response) {
		const envelope = requireObject(response);
		if (!main_core.Type.isArray(envelope.errors)) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		if (envelope.errors.length > 0) {
			if (!main_core.Type.isNil(envelope.data)) {
				throw new BulkDeleteError('INVALID_RESPONSE');
			}
			const errors = envelope.errors.map(value => {
				const error = requireObject(value);
				const code = main_core.Type.isString(error.code) && ERROR_CODES.has(error.code) ? error.code : 'OPERATION_FAILED';
				return {
					code
				};
			});
			throw new BulkDeleteError(errors[0].code, errors);
		}
		return requireObject(envelope.data);
	}
	function mapScope(value) {
		const scope = requireObject(value);
		if (scope.mode !== 'explicit' && scope.mode !== 'filter' || scope.allPages !== (scope.mode === 'filter') || scope.protectedMayRemain !== true) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		return {
			mode: scope.mode,
			count: mapCount(scope.count),
			allPages: scope.allPages,
			protectedMayRemain: true
		};
	}
	function mapSelection(data) {
		return {
			selectionRef: mapRef(data.selectionRef),
			scope: mapScope(data.scope)
		};
	}
	function mapPrepared(data) {
		if (data.done === false) {
			return {
				done: false,
				selectionRef: mapRef(data.selectionRef),
				processed: mapCount(data.processed),
				total: mapCount(data.total)
			};
		}
		if (data.done !== true) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		return {
			done: true,
			operationRef: mapRef(data.operationRef),
			scope: mapScope(data.scope)
		};
	}
	function mapProgress(data, operationRef) {
		const state = data.state;
		if (data.operationRef !== operationRef || state !== 'running' && state !== 'completed' && state !== 'failed' && state !== 'cancelled' || data.done !== (data.state !== 'running') || !main_core.Type.isArray(data.reasons) || data.reasons.length > 10 || !main_core.Type.isUndefined(data.uncertain) && !main_core.Type.isBoolean(data.uncertain) || data.uncertain === true && state !== 'failed') {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		const progress = {
			operationRef,
			state,
			done: data.done,
			processed: mapCount(data.processed),
			deleted: mapCount(data.deleted),
			skipped: mapCount(data.skipped),
			failed: mapCount(data.failed),
			reasons: data.reasons.map(value => {
				const reason = requireObject(value);
				if (!main_core.Type.isString(reason.code) || !REASON_CODES.has(reason.code)) {
					throw new BulkDeleteError('INVALID_RESPONSE');
				}
				return {
					code: reason.code,
					count: mapCount(reason.count)
				};
			})
		};
		if (progress.processed !== progress.deleted + progress.skipped + progress.failed) {
			throw new BulkDeleteError('INVALID_RESPONSE');
		}
		if (progress.state === 'running') {
			progress.nextStepRef = mapRef(data.nextStepRef);
		}
		if (!main_core.Type.isUndefined(data.uncertain)) {
			progress.uncertain = data.uncertain;
		}
		return progress;
	}

	class Operation {
		#state = 'idle';
		#prepared = null;
		#progress = null;
		#errorCode = null;
		#retryStepRef = null;
		get operationRef() {
			return this.#prepared?.operationRef ?? null;
		}
		get retryStepRef() {
			return this.#retryStepRef;
		}
		getSnapshot() {
			return {
				state: this.#state,
				scope: this.#prepared ? {
					...this.#prepared.scope
				} : null,
				progress: this.#progress ? {
					...this.#progress,
					reasons: this.#progress.reasons.map(reason => ({
						...reason
					}))
				} : null,
				errorCode: this.#errorCode,
				canRetry: this.#state === 'failed' && this.#retryStepRef !== null,
				fullSuccess: this.#state === 'completed' && this.#progress?.failed === 0 && this.#progress?.skipped === 0 && this.#progress?.uncertain !== true
			};
		}
		reset() {
			this.#state = 'idle';
			this.#prepared = null;
			this.#progress = null;
			this.#errorCode = null;
			this.#retryStepRef = null;
		}
		beginPreparation() {
			this.reset();
			this.#state = 'preparing';
		}
		setPrepared(prepared) {
			this.#prepared = {
				...prepared,
				scope: {
					...prepared.scope
				}
			};
			this.#state = 'confirming';
		}
		beginRunning() {
			this.#state = 'running';
			this.#errorCode = null;
			this.#retryStepRef = null;
		}
		setProgress(progress) {
			this.#progress = {
				...progress,
				reasons: progress.reasons.map(reason => ({
					...reason
				}))
			};
			this.#state = progress.uncertain ? 'failed' : progress.state;
			this.#retryStepRef = null;
		}
		cancel(uncertain = false) {
			this.#state = 'cancelled';
			this.#retryStepRef = null;
			this.#progress ??= {
				operationRef: this.operationRef ?? '',
				state: 'running',
				done: false,
				processed: 0,
				deleted: 0,
				skipped: 0,
				failed: 0,
				reasons: []
			};
			if (uncertain) {
				this.#progress.uncertain = true;
			}
		}
		fail(errorCode, retryStepRef = null) {
			this.#state = 'failed';
			this.#errorCode = errorCode;
			this.#retryStepRef = retryStepRef;
		}
	}

	class DeleteHistory {
		#renderRef;
		#service;
		#operation = new Operation();
		#revision = 0;
		#handlers = new Set();
		#cancelRequested = false;
		#inFlight = false;
		#cancelInFlight = false;
		constructor(renderRef, service) {
			this.#renderRef = renderRef;
			this.#service = service;
		}
		getSnapshot() {
			return this.#operation.getSnapshot();
		}
		subscribe(handler) {
			this.#handlers.add(handler);
			return () => {
				this.#handlers.delete(handler);
			};
		}
		async prepareSelection(mode, ids) {
			if (this.getSnapshot().state === 'running') {
				throw new BulkDeleteError('BUSY');
			}
			const revision = ++this.#revision;
			this.#cancelRequested = false;
			this.#operation.beginPreparation();
			this.#notify();
			try {
				if (mode === 'explicit' && !main_core.Type.isArrayFilled(ids)) {
					throw new BulkDeleteError('EMPTY_SELECTION');
				}
				const selection = mode === 'filter' ? await this.#service.select(this.#renderRef, mode) : await this.#service.select(this.#renderRef, mode, ids);
				this.#requireCurrent(revision);
				if (selection.scope.count === 0) {
					throw new BulkDeleteError('EMPTY_SELECTION');
				}
				let prepared = await this.#service.prepare(selection.selectionRef);
				this.#requireCurrent(revision);
				while (!prepared.done) {
					prepared = await this.#service.prepare(prepared.selectionRef);
					this.#requireCurrent(revision);
				}
				if (prepared.scope.count === 0) {
					throw new BulkDeleteError('EMPTY_SELECTION');
				}
				this.#operation.setPrepared(prepared);
				this.#notify();
				return {
					...prepared.scope
				};
			} catch (error) {
				if (revision === this.#revision) {
					this.#operation.fail(this.#errorCode(error));
					this.#notify();
				}
				throw error;
			}
		}
		async confirm() {
			if (this.getSnapshot().state !== 'confirming') {
				return;
			}
			this.#operation.beginRunning();
			this.#notify();
			if (this.getSnapshot().state !== 'running') {
				return;
			}
			const progress = await this.#request(() => this.#service.start(requireRef(this.#operation.operationRef)));
			if (progress) {
				await this.#continue(progress);
			}
		}
		cancel() {
			const state = this.getSnapshot().state;
			if (state === 'running') {
				this.#cancelRequested = true;
				if (!this.#inFlight) {
					void this.#finishCancellation();
				}
			} else if (state === 'preparing' || state === 'confirming') {
				this.invalidate();
			}
		}
		invalidate(renderRef = this.#renderRef) {
			if (this.getSnapshot().state === 'running') {
				return;
			}
			this.#renderRef = renderRef;
			this.#revision++;
			this.#cancelRequested = false;
			this.#operation.reset();
			this.#notify();
		}
		async retry() {
			if (!this.getSnapshot().canRetry) {
				return;
			}
			const stepRef = this.#operation.retryStepRef;
			if (!stepRef) {
				return;
			}
			this.#operation.beginRunning();
			this.#notify();
			if (this.getSnapshot().state !== 'running') {
				return;
			}
			const progress = await this.#step(stepRef);
			if (progress) {
				await this.#continue(progress);
			}
		}
		async #continue(progress) {
			let current = progress;
			while (current) {
				this.#operation.setProgress(current);
				this.#notify();
				if (this.#cancelRequested && this.getSnapshot().state === 'running') {
					await this.#finishCancellation();
					return;
				}
				if (this.getSnapshot().state !== 'running') {
					return;
				}
				current = await this.#step(requireRef(current.nextStepRef));
			}
		}
		async #finishCancellation() {
			if (this.#cancelInFlight || this.getSnapshot().state !== 'running') {
				return;
			}
			this.#cancelInFlight = true;
			const progress = await this.#request(() => this.#service.cancel(requireRef(this.#operation.operationRef)));
			this.#cancelInFlight = false;
			if (progress) {
				this.#operation.setProgress(progress);
				this.#notify();
			}
		}
		async #step(stepRef) {
			return this.#request(() => this.#service.step(requireRef(this.#operation.operationRef), stepRef), stepRef);
		}
		async #request(action, stepRef = null) {
			this.#inFlight = true;
			try {
				const progress = await action();
				this.#inFlight = false;
				return progress;
			} catch (error) {
				this.#inFlight = false;
				const code = this.#errorCode(error);
				this.#operation.fail(code, code === 'NETWORK_ERROR' ? stepRef : null);
				if (this.#cancelRequested) {
					this.#operation.cancel(stepRef !== null && (code === 'NETWORK_ERROR' || code === 'INVALID_RESPONSE' || code === 'OPERATION_FAILED'));
				}
				this.#notify();
				return null;
			}
		}
		#requireCurrent(revision) {
			if (revision !== this.#revision) {
				throw new BulkDeleteError('INVALID_CONTEXT');
			}
		}
		#errorCode(error) {
			if (error instanceof BulkDeleteError) {
				return error.code;
			}
			if (main_core.Type.isObject(error)) {
				const transport = error;
				const nested = main_core.Type.isArrayFilled(transport.errors) ? transport.errors[0] : null;
				if (transport.code === 'NETWORK_ERROR' || main_core.Type.isObject(nested) && nested.code === 'NETWORK_ERROR') {
					return 'NETWORK_ERROR';
				}
			}
			return 'OPERATION_FAILED';
		}
		#notify() {
			for (const handler of this.#handlers) {
				handler(this.getSnapshot());
			}
		}
	}

	class BulkDeleteService {
		#serviceUrl;
		constructor(serviceUrl) {
			if (!main_core.Type.isStringFilled(serviceUrl) || !serviceUrl.startsWith('/') || serviceUrl.startsWith('//') || serviceUrl.includes('?') || serviceUrl.includes('#')) {
				throw new BulkDeleteError('INVALID_CONTEXT');
			}
			this.#serviceUrl = serviceUrl;
		}
		async select(renderRef, mode, ids) {
			requireRef(renderRef);
			const data = {
				renderRef,
				mode
			};
			if (mode === 'explicit') {
				if (!main_core.Type.isArrayFilled(ids) || ids.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
					throw new BulkDeleteError('INVALID_SELECTION');
				}
				data.ids = [...ids];
			} else if (mode !== 'filter' || !main_core.Type.isUndefined(ids)) {
				throw new BulkDeleteError('INVALID_SELECTION');
			}
			return mapSelection(await this.#post('BULK_DELETE_SELECT', data));
		}
		async prepare(selectionRef) {
			return mapPrepared(await this.#post('BULK_DELETE_PREPARE', {
				selectionRef: requireRef(selectionRef)
			}));
		}
		async start(operationRef) {
			const data = await this.#post('BULK_DELETE_START', {
				operationRef: requireRef(operationRef)
			});
			return mapProgress(data, operationRef);
		}
		async step(operationRef, stepRef) {
			const data = await this.#post('BULK_DELETE_STEP', {
				operationRef: requireRef(operationRef),
				stepRef: requireRef(stepRef)
			});
			return mapProgress(data, operationRef);
		}
		async cancel(operationRef) {
			const data = await this.#post('BULK_DELETE_CANCEL', {
				operationRef: requireRef(operationRef)
			});
			return mapProgress(data, operationRef);
		}
		async #post(action, data) {
			const sessid = main_core.bitrix_sessid();
			if (!main_core.Type.isStringFilled(sessid)) {
				throw new BulkDeleteError('INVALID_SESSID');
			}
			let response = null;
			try {
				response = await main_core.ajax.promise({
					url: this.#serviceUrl,
					method: 'POST',
					dataType: 'json',
					data: {
						ACTION: action,
						...data,
						sessid
					}
				});
			} catch {
				throw new BulkDeleteError('NETWORK_ERROR');
			}
			if (main_core.Type.isNil(response)) {
				throw new BulkDeleteError('NETWORK_ERROR');
			}
			return mapEnvelope(response);
		}
	}

	class HistoryBulkDelete {
		#gridId;
		#mounted = false;
		#application = null;
		#grid = null;
		#subscribed = false;
		#awaitingUpdate = false;
		#seenContexts = new WeakSet();
		#seenResponses = new WeakSet();
		#requestPending = false;
		#requestSequence = 0;
		#dispatchSequence = null;
		#responseSequence = null;
		#renderRef = null;
		#result = null;
		#options = null;
		#requestData = null;
		#originalRequest = null;
		static #instances = new Map();
		static mount(options, grid, presentationContainer) {
			if (!this.#isValidBootstrap(options)) {
				throw new TypeError('Invalid bootstrap');
			}
			const current = this.#instances.get(options.gridId ?? '');
			if (current && options.enabled) {
				current.#remount(options, grid, presentationContainer);
				return current;
			}
			current?.destroy();
			const instance = new HistoryBulkDelete(options, grid, presentationContainer);
			if (options.enabled) {
				this.#instances.set(options.gridId ?? '', instance);
			}
			return instance;
		}
		static apply(gridId) {
			void this.#instances.get(gridId)?.apply();
		}
		constructor(options, grid, presentationContainer) {
			this.#gridId = options.gridId ?? '';
			if (options.enabled) {
				this.#mounted = true;
				this.#subscribed = true;
				main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.#handleGridRequest);
				main_core_events.EventEmitter.subscribe('Grid::updated', this.#handleGridUpdated);
				const platform = window;
				this.#grid = grid ?? platform.BX?.Main?.gridManager?.getInstanceById(this.#gridId) ?? null;
				if (this.#grid) {
					this.#installRequestFailureHandler();
					const container = presentationContainer ?? document.getElementById(`crm-history-bulk-delete-${this.#gridId}-progress`) ?? this.#createPresentationContainer();
					this.#result = new Result(container);
					this.#createApplication(options);
					this.#renderRef = options.renderRef ?? null;
					this.#rememberContexts();
					this.#rememberResponse();
				}
			}
		}
		isMounted() {
			return this.#mounted;
		}
		destroy() {
			this.#requestSequence++;
			this.#requestPending = false;
			this.#responseSequence = null;
			this.#restoreRequestHandler();
			if (this.#subscribed) {
				main_core_events.EventEmitter.unsubscribe('Grid::beforeRequest', this.#handleGridRequest);
				main_core_events.EventEmitter.unsubscribe('Grid::updated', this.#handleGridUpdated);
				this.#subscribed = false;
				this.#awaitingUpdate = false;
				this.#mounted = false;
				this.#application?.destroy();
				this.#result?.destroy();
				if (HistoryBulkDelete.#instances.get(this.#gridId) === this) {
					HistoryBulkDelete.#instances.delete(this.#gridId);
				}
			}
		}
		async apply() {
			if (this.#mounted && !this.#awaitingUpdate) {
				await this.#application?.apply();
			}
		}
		async whenIdle() {
			await this.#application?.whenIdle();
		}
		#handleGridRequest = event => {
			const [source, request] = event.getData();
			if (this.#grid && source === this.#grid.getData() && source.parent === this.#grid && request?.gridId === this.#gridId && request.cancelRequest !== true) {
				if (this.#application?.isRunning()) {
					request.cancelRequest = true;
					this.#grid.tableUnfade();
				} else {
					if (this.#dispatchSequence === null) {
						this.#requestSequence++;
					}
					if (this.#renderRef && main_core.Type.isPlainObject(request.data)) {
						request.data.crm_history_bulk_delete_render_ref = this.#renderRef;
						request.method = 'POST';
					}
					this.#rememberContexts();
					this.#rememberResponse();
					this.#requestPending = true;
					this.#awaitingUpdate = true;
					this.#mounted = false;
					if (!this.#application?.isReloading()) {
						this.#application?.destroy(false);
						this.#application = null;
					}
				}
			}
		};
		#handleGridUpdated = event => {
			const [grid] = event.getData();
			if (!this.#subscribed || grid !== this.#grid || this.#application?.isRunning()) {
				return;
			}
			const response = this.#grid?.getData().getResponse();
			const responseSequence = this.#responseSequence ?? this.#requestSequence;
			this.#responseSequence = null;
			if (responseSequence !== this.#requestSequence) {
				this.#rememberResponse();
				return;
			}
			if (!this.#requestPending) {
				return;
			}
			this.#requestPending = false;
			const fresh = response instanceof Element && !response.isConnected && response.id !== '' && response !== this.#grid?.getContainer() && response.id === this.#grid?.getContainer().id && !this.#seenResponses.has(response);
			if (response instanceof Element) {
				this.#seenResponses.add(response);
			}
			this.#application?.destroy(false);
			this.#application = null;
			this.#mounted = false;
			this.#awaitingUpdate = true;
			this.#renderRef = null;
			if (fresh) {
				const options = this.#readUpdatedBootstrap(response);
				if (options) {
					this.#createApplication(options);
					this.#renderRef = options.renderRef ?? null;
					this.#awaitingUpdate = false;
					this.#mounted = true;
					return;
				}
			}
			this.#rememberContexts();
			if (response instanceof Element) {
				this.#getContexts(response).forEach(context => this.#seenContexts.add(context));
			}
			this.#grid?.disableActionsPanel();
		};
		#handleGridRequestFailure = sequence => {
			if (sequence !== this.#requestSequence || !this.#subscribed || !this.#requestPending || !this.#grid || !this.#options) {
				return;
			}
			this.#requestPending = false;
			this.#awaitingUpdate = false;
			this.#application?.destroy(false);
			this.#application = null;
			this.#createApplication(this.#options);
			this.#mounted = true;
			this.#grid.tableUnfade();
			this.#rememberContexts();
			this.#rememberResponse();
		};
		#readUpdatedBootstrap(response) {
			const contexts = this.#getContexts(response);
			const panels = response.querySelectorAll('.main-grid-action-panel');
			const live = this.#getContexts();
			const transferred = contexts.length === 0 && panels.length === 1 && panels[0].childElementCount === 0 && live.length === 1;
			const node = contexts.length === 1 ? contexts[0] : transferred ? live[0] : null;
			const unseen = node && !this.#seenContexts.has(node);
			this.#rememberContexts();
			contexts.forEach(context => this.#seenContexts.add(context));
			if (!unseen || !node.matches('span[hidden]') || node.childElementCount !== 0 || panels.length !== 1 || live.length > 1 || response.querySelectorAll('[data-crm-history-bulk-delete-context]').length !== contexts.length) {
				return null;
			}
			try {
				const options = JSON.parse(node.getAttribute('data-crm-history-bulk-delete-context') ?? '');
				return HistoryBulkDelete.#isValidBootstrap(options) && options.enabled && options.gridId === this.#gridId ? options : null;
			} catch {
				return null;
			}
		}
		#createApplication(options) {
			this.#options = options;
			if (this.#grid && this.#result) {
				this.#application = new HistoryBulkDeleteApplication(this.#grid, new DeleteHistory(options.renderRef ?? '', new BulkDeleteService(options.serviceUrl ?? '')), this.#result);
			}
		}
		#remount(options, grid, presentationContainer) {
			if (this.#application?.isRunning()) {
				return;
			}
			this.#application?.destroy(false);
			if (grid && grid !== this.#grid) {
				this.#restoreRequestHandler();
				this.#grid = grid;
				this.#installRequestFailureHandler();
			}
			if (!this.#result && this.#grid) {
				const container = presentationContainer ?? document.getElementById(`crm-history-bulk-delete-${this.#gridId}-progress`) ?? this.#createPresentationContainer();
				this.#result = new Result(container);
			}
			this.#createApplication(options);
			this.#renderRef = options.renderRef ?? null;
			this.#requestSequence++;
			this.#requestPending = false;
			this.#responseSequence = null;
			this.#awaitingUpdate = false;
			this.#mounted = true;
			this.#rememberContexts();
			this.#rememberResponse();
		}
		#installRequestFailureHandler() {
			const data = this.#grid?.getData();
			if (!data || !main_core.Type.isFunction(data.request) || this.#originalRequest) {
				return;
			}
			this.#requestData = data;
			this.#originalRequest = data.request;
			data.request = (...args) => {
				const sequence = ++this.#requestSequence;
				this.#dispatchSequence = sequence;
				const requestArgs = [...args];
				const then = requestArgs[4];
				const error = requestArgs[5];
				const rememberResponse = () => {
					this.#responseSequence = sequence;
				};
				const handleFailure = () => {
					this.#handleGridRequestFailure(sequence);
				};
				requestArgs[4] = function (...thenArgs) {
					rememberResponse();
					if (main_core.Type.isFunction(then)) {
						then.apply(this, thenArgs);
					}
				};
				requestArgs[5] = function (...errorArgs) {
					handleFailure();
					if (main_core.Type.isFunction(error)) {
						error.apply(this, errorArgs);
					}
				};
				try {
					return this.#originalRequest?.apply(data, requestArgs);
				} finally {
					this.#dispatchSequence = null;
				}
			};
		}
		#restoreRequestHandler() {
			if (this.#requestData && this.#originalRequest && this.#requestData.request) {
				this.#requestData.request = this.#originalRequest;
			}
			this.#requestData = null;
			this.#originalRequest = null;
		}
		#createPresentationContainer() {
			const container = document.createElement('div');
			container.id = `crm-history-bulk-delete-${this.#gridId}-progress`;
			container.hidden = true;
			this.#grid?.getContainer().before(container);
			return container;
		}
		#getContexts(root = this.#grid?.getContainer() ?? null) {
			return [...(root?.querySelectorAll('.main-grid-action-panel [data-crm-history-bulk-delete-context]') ?? [])];
		}
		#rememberResponse() {
			const response = this.#grid?.getData().getResponse();
			if (response instanceof Element) {
				this.#seenResponses.add(response);
				this.#getContexts(response).forEach(node => this.#seenContexts.add(node));
			}
		}
		#rememberContexts() {
			this.#getContexts().forEach(node => this.#seenContexts.add(node));
		}
		static #isValidBootstrap(options) {
			return main_core.Type.isPlainObject(options) && options.version === 1 && main_core.Type.isBoolean(options.enabled) && (!options.enabled || main_core.Type.isStringFilled(options.renderRef) && main_core.Type.isStringFilled(options.gridId) && options.serviceUrl === '/bitrix/components/bitrix/crm.event.view/list.ajax.php');
		}
	}

	exports.HistoryBulkDelete = HistoryBulkDelete;

})(this.BX.Crm.Event = this.BX.Crm.Event || {}, BX, BX.Event, BX.UI);
//# sourceMappingURL=history-bulk-delete.bundle.js.map
