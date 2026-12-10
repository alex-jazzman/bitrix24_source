/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const DOWNLOAD_ACTION_ID = 'sign-hand-out-result-bulk-action-download';
	const GRID_SELECTION_EVENTS = ['Grid::thereSelectedRows', 'Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::noSelectedRows', 'Grid::selectRow', 'Grid::unselectRow'];
	class HandOutResultGrid {
		#gridId;
		#operationId;
		#downloadDisabledHint;
		#api;
		#storedOnClick = null;
		#downloadAvailable = false;
		#downloadInProgress = false;
		#subscribed = false;
		#boundControls = new WeakSet();
		#onGridUpdated = event => {
			if (!this.#isOwnGridEvent(event)) {
				return;
			}
			this.#prepareRowCheckboxes();
			this.refresh();
		};
		#onGridSelectionChanged = event => {
			if (this.#isOwnGridEvent(event)) {
				this.refresh();
			}
		};
		#onUiActionPanelCreated = event => {
			const [panel] = event?.getCompatData?.() ?? [];
			if (!main_core.Type.isObject(panel) || panel.params?.gridId !== this.#gridId) {
				return;
			}
			const targetPanel = panel;
			targetPanel.handleGridSelectItem = () => {
				const selectedIds = targetPanel.grid?.getRows?.()?.getSelectedIds?.();
				if (targetPanel.showTotalSelectedBlock && main_core.Type.isArray(selectedIds)) {
					targetPanel.setTotalSelectedItems(selectedIds.length);
				}
				targetPanel.buildPanelByGroup();
			};
		};
		#onWindowUnload = () => this.destroy();
		constructor(options) {
			this.#gridId = options.gridId;
			this.#operationId = options.operationId;
			this.#downloadDisabledHint = options.downloadDisabledHint;
			this.#api = options.api ?? null;
		}
		subscribe() {
			main_core_events.EventEmitter.subscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
			main_core.Event.ready(() => {
				if (this.#subscribed || !main_core.Type.isObject(this.#getGrid())) {
					return;
				}
				this.#subscribed = true;
				main_core_events.EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
				GRID_SELECTION_EVENTS.forEach(eventName => {
					main_core_events.EventEmitter.subscribe(eventName, this.#onGridSelectionChanged);
				});
				main_core.Event.bind(window, 'unload', this.#onWindowUnload);
				this.#prepareRowCheckboxes();
				this.refresh();
			});
		}
		destroy() {
			main_core_events.EventEmitter.unsubscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
			if (!this.#subscribed) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe('Grid::updated', this.#onGridUpdated);
			GRID_SELECTION_EVENTS.forEach(eventName => {
				main_core_events.EventEmitter.unsubscribe(eventName, this.#onGridSelectionChanged);
			});
			main_core.Event.unbind(window, 'unload', this.#onWindowUnload);
			this.#subscribed = false;
		}
		refresh() {
			const itemIds = this.#getSelectedItemIds();
			this.#downloadAvailable = itemIds.length > 0 && itemIds.every(itemId => this.#hasReadyFile(itemId));
			this.#render();
		}
		async downloadSelected() {
			const itemIds = this.#getSelectedItemIds();
			if (this.#downloadInProgress || itemIds.length === 0 || itemIds.some(itemId => !this.#hasReadyFile(itemId))) {
				return;
			}
			this.#downloadInProgress = true;
			this.#render();
			const grid = this.#getGrid();
			const gridContainer = grid?.getContainer() ?? null;
			grid?.tableFade();
			main_core.Dom.attr(gridContainer, 'aria-busy', 'true');
			try {
				const api = await this.#getApi();
				api.downloadArchive(this.#operationId, itemIds);
			} catch (error) {
				console.error(error);
			} finally {
				grid?.tableUnfade();
				main_core.Dom.attr(gridContainer, 'aria-busy', null);
				this.#downloadInProgress = false;
				this.refresh();
			}
		}
		async #getApi() {
			if (this.#api === null) {
				const {
					Api
				} = await main_core.Runtime.loadExtension('sign.v2.api');
				this.#api = new Api().handOut;
			}
			return this.#api;
		}
		#isOwnGridEvent(event) {
			const [eventGrid] = event?.getCompatData?.() ?? [];
			if (!main_core.Type.isObject(eventGrid)) {
				return false;
			}
			const grid = eventGrid;
			return grid === this.#getGrid() || grid.getId?.() === this.#gridId;
		}
		#getGrid() {
			return BX.Main.gridManager?.getInstanceById(this.#gridId) ?? BX.Main.gridManager?.getById(this.#gridId)?.instance ?? null;
		}
		#getSelectedItemIds() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return [];
			}
			return grid.getRows().getSelectedIds().map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		}
		#hasReadyFile(itemId) {
			const grid = this.#getGrid();
			const row = grid?.getContainer()?.querySelector(`.main-grid-row[data-id="${itemId}"]`);
			return row?.dataset.downloadAvailable === 'true';
		}
		#render() {
			const control = document.getElementById(DOWNLOAD_ACTION_ID);
			if (control === null) {
				return;
			}
			this.#prepareControl(control);
			const enabled = this.#downloadAvailable && !this.#downloadInProgress;
			const disabledHint = this.#downloadAvailable || this.#downloadInProgress ? '' : this.#downloadDisabledHint;
			this.#toggleDownload(enabled);
			main_core.Dom.attr(control, 'title', enabled ? '' : disabledHint);
			control.setAttribute('aria-disabled', enabled ? 'false' : 'true');
			this.#setAccessibleReason(control, enabled ? '' : disabledHint);
		}
		#toggleDownload(enabled) {
			const control = document.getElementById(DOWNLOAD_ACTION_ID);
			if (control === null) {
				return;
			}
			const disabledClass = 'ui-action-panel-item-is-disabled';
			if (!enabled && !main_core.Dom.hasClass(control, disabledClass)) {
				main_core.Dom.addClass(control, disabledClass);
				main_core.Dom.style(control, 'user-select', 'none');
				this.#storedOnClick = control.onclick;
				control.onclick = () => false;
				return;
			}
			if (enabled && main_core.Dom.hasClass(control, disabledClass)) {
				main_core.Dom.removeClass(control, disabledClass);
				main_core.Dom.style(control, 'user-select', 'auto');
				control.onclick = this.#storedOnClick;
			}
		}
		#prepareControl(control) {
			const targetControl = control;
			targetControl.dataset.testid = DOWNLOAD_ACTION_ID;
			targetControl.setAttribute('role', 'button');
			targetControl.setAttribute('tabindex', '0');
			targetControl.closest('.ui-action-panel')?.setAttribute('data-testid', 'sign-hand-out-result-bulk-action-panel');
			if (this.#boundControls.has(targetControl)) {
				return;
			}
			main_core.Event.bind(targetControl, 'click', event => {
				if (targetControl.getAttribute('aria-disabled') === 'true') {
					event.preventDefault();
					event.stopImmediatePropagation();
				}
			}, true);
			main_core.Event.bind(targetControl, 'keydown', event => {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				if (targetControl.getAttribute('aria-disabled') !== 'true') {
					(document.getElementById(`${DOWNLOAD_ACTION_ID}_control`) ?? targetControl).click();
				}
			});
			this.#boundControls.add(targetControl);
		}
		#setAccessibleReason(control, reason) {
			if (reason === '') {
				control.removeAttribute('aria-label');
				return;
			}
			const text = (control.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
			control.setAttribute('aria-label', text === '' ? reason : `${text}. ${reason}`);
		}
		#prepareRowCheckboxes() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			grid.getContainer().querySelectorAll('.main-grid-row input[type="checkbox"]').forEach(checkbox => {
				const row = checkbox.closest('.main-grid-row');
				const itemId = Number(row?.dataset.id);
				if (Number.isInteger(itemId) && itemId > 0) {
					checkbox.dataset.testid = `sign-hand-out-result-row-checkbox-${itemId}`;
				}
			});
		}
	}

	exports.HandOutResultGrid = HandOutResultGrid;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.Event);
//# sourceMappingURL=hand-out-result.bundle.js.map
