import { Runtime } from 'main.core';
import { getRowValues, toList } from './role-rows';

// Row of a group of tables: T<group id> of a stored group, as the server tells it, or new_T<N> of a group
// drawn before the save.
export const GROUP_ROW_ID_PATTERN = /^(new_)?T(0|[1-9]\d*)$/;

// Row of a table under the row of its group: <row of the group>:<table code>. The rows of a stored group repeat
// the server recognizer; the save takes the rows of a new group as the cells of the tables too.
export const TABLE_ROW_ID_PATTERN = /^((?:new_)?T(?:0|[1-9]\d*)):(.+)$/s;

// Value of a table row that follows the rights of its group.
export const INHERIT_VALUE = '-1';

export type TableRowId = {
	groupRightId: string,
	tableCode: string,
};

export function parseTableRowId(rightId: string): ?TableRowId
{
	const matches = String(rightId).match(TABLE_ROW_ID_PATTERN);
	if (!matches)
	{
		return null;
	}

	return {
		groupRightId: matches[1],
		tableCode: matches[2],
	};
}

export function isTableRowId(rightId: string): boolean
{
	return parseTableRowId(rightId) !== null;
}

export function isGroupRowId(rightId: string): boolean
{
	return GROUP_ROW_ID_PATTERN.test(String(rightId));
}

/**
 * Groups the ids of the table rows by the table: a table in several groups has a row in each of them.
 */
export function collectTableRowIds(rightIds: Iterable<string>): { [tableCode: string]: string[] }
{
	const result = {};
	for (const rightId of rightIds)
	{
		const parsed = parseTableRowId(rightId);
		if (parsed)
		{
			result[parsed.tableCode] ??= [];
			result[parsed.tableCode].push(String(rightId));
		}
	}

	return result;
}

/**
 * Rows of the tables of a group, built from the row the server gives as a pattern: in the order of the composition
 * of the group, which the server keeps for it. A code given twice keeps its first place.
 */
export function buildTableRows(
	pattern: Object,
	groupRightId: string,
	tableCodes: string[],
	tableTitles: { [tableCode: string]: string },
): Object[]
{
	const titleOf = (tableCode: string): string => String(tableTitles[tableCode] ?? tableCode);
	const codes = [...new Set(tableCodes.map(String))];

	return codes.map((tableCode: string) => ({
		...Runtime.clone(pattern),
		id: `${groupRightId}:${tableCode}`,
		title: titleOf(tableCode),
		subtitle: tableCode,
		group: groupRightId,
	}));
}

/**
 * Values the roles have for the tables, taken from the rows of the tables. The roles come either the way the server
 * gives them (accessRights is a list of { id, value }) or the way the widget keeps them (accessRights is a map of
 * { values }, the server may give one row in several items). The rows of one table hold the same value, so the
 * first row is taken.
 */
export function collectTableValues(
	userGroups: ?Iterable<Object> | ?Map<string, Object>,
): { [tableCode: string]: { [userGroupId: string]: string[] } }
{
	const result = {};
	for (const userGroup of toList(userGroups))
	{
		const userGroupId = String(userGroup?.id);
		const takenRowIds = {};
		for (const right of toList(userGroup?.accessRights))
		{
			const tableCode = parseTableRowId(right?.id)?.tableCode;
			if (!tableCode)
			{
				continue;
			}

			takenRowIds[tableCode] ??= String(right.id);
			if (takenRowIds[tableCode] !== String(right.id))
			{
				continue;
			}

			const values = getRowValues(right);
			if (values.length > 0)
			{
				result[tableCode] ??= {};
				result[tableCode][userGroupId] = [...new Set([...(result[tableCode][userGroupId] ?? []), ...values])];
			}
		}
	}

	return result;
}
