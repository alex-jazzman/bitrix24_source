import { Runtime } from 'main.core';
import { getRowValues, toList } from './role-rows';

// Row of a stored group of tables: T<group id>, the recognizer repeats the server one.
const GROUP_ROW_ID_PATTERN = /^T(0|[1-9]\d*)$/;

// Row of a table under the row of its group: T<group id>:<table code>, the recognizer repeats the server one.
export const TABLE_ROW_ID_PATTERN = /^T(0|[1-9]\d*):(.+)$/s;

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
		groupRightId: `T${matches[1]}`,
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
 * Rows of the tables of a group, built from the row the server gives as a pattern: ordered by the title of the
 * table and then by its code, the way the server orders them.
 */
export function buildTableRows(
	pattern: Object,
	groupRightId: string,
	tableCodes: string[],
	tableTitles: { [tableCode: string]: string },
): Object[]
{
	const titleOf = (tableCode: string): string => String(tableTitles[tableCode] ?? tableCode);
	const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
	const codes = [...new Set(tableCodes.map(String))].sort(
		(left, right) => collator.compare(titleOf(left), titleOf(right)) || (left < right ? -1 : Number(left > right)),
	);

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
