/* eslint-disable */
type TableAccessPopupParams = {
	tableTitle: string;
	tableCode: string;
	values: Iterable<string>;
	isReadOnly: boolean;
	canManageRules: boolean;
	bindElement: HTMLElement;
	onApply: (values: Set<string>) => void;
	groupTitle?: string;
	otherGroupTitles?: string[];
	inheritedValues?: Iterable<string> | null;
};

/**
 * What the popup knows of a chosen rule: its text and the code of its field, that the rule is gone, or that its text
 * could not be loaded.
 */
type RuleText = {
	text: string;
	fieldCode: string;
	isMissing?: boolean;
	isFailed?: boolean;
};

type TableAccessAppState = {
	table: {
		title: string;
		code: string;
	};
	group: {
		title: string;
		otherTitles: string[];
		rights: TableRights | null;
	};
	value: TableAccessState;
	hasOwnRights: boolean;
	texts: Map<number, RuleText>;
	isReadOnly: boolean;
	canManageRules: boolean;
};

type TableRights = Record<TableRightCode, boolean>;

type TableRightCode = typeof BX.BIConnector.TableRight[keyof typeof BX.BIConnector.TableRight];

type TableAccessState = {
	isInherited: boolean;
	view: boolean;
	edit: boolean;
	export: boolean;
	ruleIds: number[];
};

declare namespace BX.BIConnector {
	/**
	 * Rights of a table for a role: follows the rights of its group or holds its own, and the rules of the rows the
	 * role sees in it.
	 * Opened by a click on a cell of the table in the permission matrix; one popup at a time.
	 */
	class TableAccessPopup {
		static open(params: TableAccessPopupParams): void;
		static buildState(params: TableAccessPopupParams): TableAccessAppState;
	}

	const TableRight: Readonly<{
		view: "view";
		edit: "edit";
		export: "export";
	}>;

	const TABLE_ACCESS_POPUP_ID = "biconnector-table-access-popup";

	/**
	 * State of the popup from the values of a cell: the inherit value, no access or a set of operations, and the
	 * rules of the rows. A cell without rights follows the group, the same as the empty value of the row: the rules
	 * do not depend on the mode, so a cell of rules alone inherits too.
	 */
	function fromValues(values: Iterable<string>): TableAccessState;

	function toValues(state: TableAccessState): Set<string>;

	/**
	 * Edit and export are granted only together with view, so they turn view on, and view off takes them away.
	 */
	function toggle(state: TableAccessState, right: TableRightCode, isOn: boolean): TableAccessState;

	/**
	 * The rules of a cell are a set held in the order of the choice, at most MAX_RULES of them. The uncounted ones,
	 * deleted elsewhere, hold no place: the cell drops them on apply.
	 */
	function addRule(state: TableAccessState, ruleId: number, uncountedIds?: ReadonlySet<number>): TableAccessState;

	function removeRule(state: TableAccessState, ruleId: number): TableAccessState;

	function toRuleValue(ruleId: number): string;

	function parseRuleValue(value: string): number | null;

	const INHERIT_VALUE = "-1";

	const NO_ACCESS_VALUE = "0";

	const MAX_RULES = 10;

	const RULE_VALUE_PATTERN: RegExp;
}
