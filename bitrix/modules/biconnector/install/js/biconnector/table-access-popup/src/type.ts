import type { TableAccessState, TableRights } from './model/table-access-value';

export type TableAccessPopupParams = {
	tableTitle: string,
	// The code of the table: shown under its title, the rules of the rows are chosen among the rules of this table.
	tableCode: string,
	values: Iterable<string>,
	isReadOnly: boolean,
	// The right to set up the rules of the rows: a new rule may be made from the popup.
	canManageRules: boolean,
	// The cell the popup is opened from: it gets the focus back once the popup is closed.
	bindElement: HTMLElement,
	onApply: (values: Set<string>) => void,
	// The group of the row the cell belongs to: the table inherits its rights.
	groupTitle?: string,
	// The other groups that hold the table: the inherited rights are joined over all of them.
	otherGroupTitles?: string[],
	// The current values of the row of that group for the role: an inheriting table shows them. Not told, the
	// inherited rights are not shown.
	inheritedValues?: Iterable<string> | null,
};

/**
 * What the popup knows of a chosen rule: its text and the code of its field, that the rule is gone, or that its text
 * could not be loaded.
 */
export type RuleText = {
	text: string,
	fieldCode: string,
	isMissing?: boolean,
	isFailed?: boolean,
};

export type RuleView = {
	id: number,
	text: string,
	fieldCode: string,
	isLoading: boolean,
	isMissing: boolean,
	isFailed: boolean,
};

export type TableAccessAppState = {
	table: { title: string, code: string },
	group: { title: string, otherTitles: string[], rights: TableRights | null },
	value: TableAccessState,
	// The own rights were set within this opening of the popup: the own state comes back to them, not to the group.
	hasOwnRights: boolean,
	// The texts of the chosen rules; a rule without an entry is still loading.
	texts: Map<number, RuleText>,
	isReadOnly: boolean,
	canManageRules: boolean,
};
