/* eslint-disable */
type TableGroupAppParams = {
	groupId: string;
	groups: TableGroup[];
	tables: Table[];
	saveEnabled?: boolean;
};

type TableGroup = {
	id: string;
	name: string;
	type: string;
	tableCodes: string[];
};

type Table = {
	code: string;
	name: string;
	type: string;
};

declare namespace BX.BIConnector {
	class TableGroupPopup {
		static open(appParams: TableGroupAppParams): void;
		/**
		 * The window opened by the pointer still shows where the focus has landed: the browser draws no
		 * :focus-visible after a click, so the first control carries a mark of its own until it loses the focus.
		 */
		static focusOnOpen(container: HTMLElement): HTMLElement | null;
		/**
		 * Keeps the window open on Esc while a nested state of it, such as the editing of the name, owns the key.
		 */
		static lockEscape(): void;
		/**
		 * The window closes on the keyup of Esc, so a nested state left by the keydown of Esc gives the key back
		 * to the window only once that Esc is released.
		 */
		static unlockEscape({ byEscape }?: {
			byEscape?: boolean;
		}): void;
	}

	const TableGroupType: Readonly<{
		system: "SYSTEM";
		custom: "CUSTOM";
	}>;
}
