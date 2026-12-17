import type { TableAccessState, TableRights } from './model/table-access-value';

export type TableAccessPopupParams = {
	tableTitle: string,
	// The role the cell belongs to: it is named under the title of the popup.
	roleTitle?: string,
	// The code of the table: shown under its title, the rules of the rows are chosen among the rules of this table.
	tableCode: string,
	values: Iterable<string>,
	isReadOnly: boolean,
	// The right to set up the rules of the rows: a new rule may be made from the popup.
	canManageRules: boolean,
	// The cell the popup is opened from: it gets the focus back once the popup is closed.
	bindElement: HTMLElement,
	// The texts of the rules of the rows are those the popup knows of the applied rules, by the id of a rule.
	// Kept rules of the roles: each role keeps its own rules, the values bring none.
	onApply: (values: Set<string>, ruleTexts: Map<number, string>, options: { keepRoleRules: boolean }) => void,
	// The group of the row the cell belongs to: the table inherits its rights.
	groupTitle?: string,
	// The other groups that hold the table: the inherited rights are joined over all of them.
	otherGroupTitles?: string[],
	// The current values of the row of that group for the role: an inheriting table shows them. Not told, the
	// inherited rights are not shown.
	inheritedValues?: Iterable<string> | null,
	// The popup sets the cell for several roles at once: the values are what the roles share, the inherited rights
	// are not shown. Not told, the popup is of one role.
	roleScope?: { count: number } | null,
	// The roles had different rules of the rows: the chosen ones replace them all, and the popup warns of it.
	hasDifferentRules?: boolean,
	// The roles had different rights: no mode is chosen, and applying keeps the rights of each role until one is.
	hasDifferentRights?: boolean,
};

/**
 * What the popup knows of a chosen rule: its text, the code of its field and what it is for, that the rule is gone,
 * or that its text could not be loaded.
 */
export type RuleText = {
	text: string,
	fieldCode: string,
	description?: string,
	isMissing?: boolean,
	isFailed?: boolean,
};

export type RuleView = {
	id: number,
	text: string,
	fieldCode: string,
	description: string,
	isLoading: boolean,
	isMissing: boolean,
	isFailed: boolean,
};

export type TableAccessAppState = {
	table: { title: string, code: string },
	role: { title: string },
	group: { title: string, otherTitles: string[], rights: TableRights | null },
	value: TableAccessState,
	// The own rights were set within this opening of the popup: the own state comes back to them, not to the group.
	hasOwnRights: boolean,
	// The texts of the chosen rules; a rule without an entry is still loading.
	texts: Map<number, RuleText>,
	isReadOnly: boolean,
	canManageRules: boolean,
	roleScope: { count: number } | null,
	hasDifferentRules: boolean,
	// The roles had different rights.
	hasDifferentRights: boolean,
	// The roles hold different rights and each keeps its own until the rights of the window are changed.
	areRightsMixed: boolean,
	// The roles had different rules and each keeps its own: the rules of the window are not applied.
	keepRoleRules: boolean,
};
