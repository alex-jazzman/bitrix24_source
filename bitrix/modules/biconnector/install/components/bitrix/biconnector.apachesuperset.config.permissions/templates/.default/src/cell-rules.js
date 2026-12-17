import { parseRuleValue } from 'biconnector.table-access-popup';
import { parseTableRowId } from './table-row';
import { type Layer, cloneLayer, copyCurrent, getRowValues, layerKey, toList } from './role-rows';

/**
 * Rules of rows of the table cells of the roles, kept aside of the widget: a mass action of a column sets the rows
 * to values without rules, and the mirror gives them back. The saved layer comes from the server, the current one
 * follows the popup and the changes with rules; the reset of the screen copies the saved layer into the current one.
 */
export class CellRulesMirror
{
	saved: Layer<number> = new Map();
	current: Layer<number> = new Map();

	/**
	 * Takes the roles as the template passes them (a list with lists of values) or as the widget hands them back
	 * after the save (a map of roles with maps of values).
	 */
	loadSaved(userGroups: Array<Object> | Map<string, Object> | Object): void
	{
		const saved = new Map();
		for (const userGroup of toList(userGroups))
		{
			for (const accessRight of toList(userGroup?.accessRights))
			{
				const tableRow = parseTableRowId(accessRight?.id);
				if (!tableRow)
				{
					continue;
				}

				const key = layerKey(userGroup.id, tableRow.tableCode);
				const ruleIds = saved.get(key) ?? [];
				// the rows of one table carry one set, a row repeated in the list adds its values to the previous one
				for (const ruleId of CellRulesMirror.getRuleIds(getRowValues(accessRight)))
				{
					if (!ruleIds.includes(ruleId))
					{
						ruleIds.push(ruleId);
					}
				}
				saved.set(key, ruleIds);
			}
		}

		this.saved = saved;
	}

	resetToSaved(): void
	{
		this.current = cloneLayer(this.saved);
	}

	get(userGroupId: string, tableCode: string): number[]
	{
		return [...(this.current.get(layerKey(userGroupId, tableCode)) ?? [])];
	}

	set(userGroupId: string, tableCode: string, ruleIds: number[]): void
	{
		this.current.set(layerKey(userGroupId, tableCode), [...ruleIds]);
	}

	/**
	 * The current cells that hold rules: the role, the table and the ids of the rules.
	 */
	getCellsWithRules(): Array<{ userGroupId: string, tableCode: string, ruleIds: number[] }>
	{
		const cells = [];
		for (const [key, ruleIds] of this.current)
		{
			if (ruleIds.length > 0)
			{
				const [userGroupId, tableCode] = JSON.parse(key);
				cells.push({ userGroupId, tableCode, ruleIds: [...ruleIds] });
			}
		}

		return cells;
	}

	/**
	 * A copy of a role gets the current rules of its source; it is not saved, so the saved layer knows nothing of it.
	 */
	copyUserGroup(sourceUserGroupId: string, userGroupId: string): void
	{
		this.current = copyCurrent(this.current, sourceUserGroupId, userGroupId);
	}

	static getRuleIds(values: Iterable<string>): number[]
	{
		const ruleIds = [];
		for (const value of values)
		{
			const ruleId = parseRuleValue(String(value));
			if (ruleId !== null && !ruleIds.includes(ruleId))
			{
				ruleIds.push(ruleId);
			}
		}

		return ruleIds;
	}
}
