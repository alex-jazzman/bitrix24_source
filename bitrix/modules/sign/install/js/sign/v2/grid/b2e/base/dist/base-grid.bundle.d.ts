/* eslint-disable */
type GridRow = {
	actionsMenu?: BX.Main.Menu | null;
	actions: BX.Main.MenuItemOptions[] | null;
	getActions: () => BX.Main.MenuItemOptions[] | null;
	getCheckbox: () => HTMLInputElement | null;
	getCells: () => HTMLElement[];
	getCellById: (id: string) => HTMLElement | null;
	getDataset: () => DOMStringMap;
};

type Grid = {
	getId: () => string;
	getRows: () => GridRows;
	reloadTable: () => void;
};

type GridRows = {
	getBodyChild: () => GridRow[];
	getRows: () => GridRow[];
};

declare namespace BX.Sign.V2.Grid.B2e {
	abstract class BaseGrid {
		constructor(gridId: string, actionPanel?: BX.Sign.V2.Grid.Components.ActionPanel | null);
		/**
		 * The grid re-creates its rows on every reload, so the action seeding below is
		 * re-applied after each update.
		 */
		subscribeOnGridEvents(): void;
		protected isOwnGridEvent(event: BX.Event.BaseEvent): boolean;
		protected abstract syncWithGridState(): void;
		protected setActionButtonVisible(id: string, visible: boolean): void;
		protected setActionButtonDisabled(id: string, disabled: boolean): void;
		protected getGrid(): Grid | null;
		protected reload(): void;
	}
}
