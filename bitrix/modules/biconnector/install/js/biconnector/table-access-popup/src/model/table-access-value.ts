export const INHERIT_VALUE = '-1';
export const NO_ACCESS_VALUE = '0';
export const MAX_RULES = 10;
// A rule of the rows rides in the value of the cell as R and its id: a positive integer without leading zeros.
export const RULE_VALUE_PATTERN = /^R[1-9]\d*$/;
const RULE_VALUE_PREFIX = 'R';

export const TableRight = Object.freeze({
	view: 'view',
	edit: 'edit',
	export: 'export',
});

export type TableRightCode = typeof TableRight[keyof typeof TableRight];

export type TableAccessState = {
	isInherited: boolean,
	view: boolean,
	edit: boolean,
	export: boolean,
	ruleIds: number[],
};

// The ids repeat the operation codes of the server: view, edit and export of a table.
const RIGHT_VALUES: Readonly<Record<TableRightCode, string>> = Object.freeze({
	[TableRight.view]: '201',
	[TableRight.edit]: '202',
	[TableRight.export]: '203',
});

export function toRuleValue(ruleId: number): string
{
	return `${RULE_VALUE_PREFIX}${ruleId}`;
}

export function parseRuleValue(value: string): number | null
{
	return RULE_VALUE_PATTERN.test(value) ? Number(value.slice(RULE_VALUE_PREFIX.length)) : null;
}

/**
 * State of the popup from the values of a cell: the inherit value, no access or a set of operations, and the
 * rules of the rows. A cell without rights follows the group, the same as the empty value of the row: the rules
 * do not depend on the mode, so a cell of rules alone inherits too.
 */
export function fromValues(values: Iterable<string>): TableAccessState
{
	const rightValues: Set<string> = new Set();
	const ruleIds: number[] = [];
	for (const value of [...values].map(String))
	{
		if (!value.startsWith(RULE_VALUE_PREFIX))
		{
			rightValues.add(value);

			continue;
		}

		const ruleId = parseRuleValue(value);
		if (ruleId !== null && !ruleIds.includes(ruleId))
		{
			ruleIds.push(ruleId);
		}
	}

	if (rightValues.size === 0 || rightValues.has(INHERIT_VALUE))
	{
		return { isInherited: true, view: false, edit: false, export: false, ruleIds };
	}

	return {
		isInherited: false,
		view: rightValues.has(RIGHT_VALUES.view),
		edit: rightValues.has(RIGHT_VALUES.edit),
		export: rightValues.has(RIGHT_VALUES.export),
		ruleIds,
	};
}

export type TableRights = Record<TableRightCode, boolean>;

/**
 * The rights a row of a group gives to its tables: the row has the same operation codes as a table and no inherit
 * value of its own.
 */
export function rightsOf(values: Iterable<string>): TableRights
{
	const rightValues: Set<string> = new Set([...values].map(String));

	return {
		view: rightValues.has(RIGHT_VALUES.view),
		edit: rightValues.has(RIGHT_VALUES.edit),
		export: rightValues.has(RIGHT_VALUES.export),
	};
}

export function toValues(state: TableAccessState): Set<string>
{
	const values: Set<string> = new Set();
	if (state.isInherited)
	{
		values.add(INHERIT_VALUE);
	}
	else
	{
		for (const right of Object.values(TableRight))
		{
			if (state[right])
			{
				values.add(RIGHT_VALUES[right]);
			}
		}

		if (values.size === 0)
		{
			values.add(NO_ACCESS_VALUE);
		}
	}

	for (const ruleId of state.ruleIds)
	{
		values.add(toRuleValue(ruleId));
	}

	return values;
}

/**
 * The rules of a cell are a set held in the order of the choice, at most MAX_RULES of them. The uncounted ones,
 * deleted elsewhere, hold no place: the cell drops them on apply.
 */
export function addRule(
	state: TableAccessState,
	ruleId: number,
	uncountedIds: ReadonlySet<number> = new Set(),
): TableAccessState
{
	const count: number = state.ruleIds.filter((id: number) => !uncountedIds.has(id)).length;
	if (state.ruleIds.includes(ruleId) || count >= MAX_RULES)
	{
		return state;
	}

	return { ...state, ruleIds: [...state.ruleIds, ruleId] };
}

export function removeRule(state: TableAccessState, ruleId: number): TableAccessState
{
	return { ...state, ruleIds: state.ruleIds.filter((id: number) => id !== ruleId) };
}

/**
 * Edit and export are granted only together with view, so they turn view on, and view off takes them away.
 */
export function toggle(state: TableAccessState, right: TableRightCode, isOn: boolean): TableAccessState
{
	const next: TableAccessState = { ...state, [right]: isOn };
	if (isOn && right !== TableRight.view)
	{
		next.view = true;
	}

	if (!isOn && right === TableRight.view)
	{
		next.edit = false;
		next.export = false;
	}

	return next;
}
