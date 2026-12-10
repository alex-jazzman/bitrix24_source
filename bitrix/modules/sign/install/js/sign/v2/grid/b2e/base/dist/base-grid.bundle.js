/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, main_core_events, sign_v2_grid_components_actionPanel) {
	'use strict';

	const GRID_CHANGE_EVENTS = Object.freeze(['Grid::updated', 'Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows', 'Grid::noSelectedRows', 'Grid::selectRow', 'Grid::unselectRow']);
	class BaseGrid {
		#gridId;
		#actionPanel;
		#subscribedOnGridEvents = false;
		#onGridChanged = event => {
			if (this.isOwnGridEvent(event)) {
				this.#seedEmptyActionsForRowsWithoutActions();
				setTimeout(() => this.syncWithGridState(), 0);
			}
		};
		constructor(gridId, actionPanel = null) {
			this.#gridId = gridId;
			this.#actionPanel = actionPanel ?? new sign_v2_grid_components_actionPanel.ActionPanel();
		}
		subscribeOnGridEvents() {
			main_core.Event.ready(() => {
				if (this.#subscribedOnGridEvents || !main_core.Type.isObject(this.getGrid())) {
					return;
				}
				this.#subscribedOnGridEvents = true;
				for (const eventName of GRID_CHANGE_EVENTS) {
					main_core_events.EventEmitter.subscribe(eventName, this.#onGridChanged);
				}
				this.#seedEmptyActionsForRowsWithoutActions();
				this.syncWithGridState();
			});
		}
		#seedEmptyActionsForRowsWithoutActions() {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			for (const row of grid.getRows().getBodyChild()) {
				if (!main_core.Type.isArray(row.getActions())) {
					row.actions = [];
				}
			}
		}
		isOwnGridEvent(event) {
			const [eventGrid] = event?.getCompatData?.() ?? [];
			if (!main_core.Type.isObject(eventGrid)) {
				return true;
			}
			const grid = eventGrid;
			return grid === this.getGrid() || main_core.Type.isFunction(grid.getId) && grid.getId() === this.#gridId;
		}
		setActionButtonVisible(id, visible) {
			this.#actionPanel.toggleActionButtonVisibility(id, visible);
		}
		setActionButtonDisabled(id, disabled) {
			this.#actionPanel.toggleActionButton(id, !disabled);
		}
		getGrid() {
			return BX.Main.gridManager.getInstanceById(this.#gridId);
		}
		reload() {
			const grid = this.getGrid();
			if (main_core.Type.isObject(grid)) {
				grid.reloadTable();
			}
		}
	}

	exports.BaseGrid = BaseGrid;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.Event, BX.Sign.V2.Grid.Components);
//# sourceMappingURL=base-grid.bundle.js.map
