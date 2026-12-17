import { isGroupRowId } from './table-row';
import { type Layer, cloneLayer, copyCurrent, getRowValues, layerKey, toList } from './role-rows';

/**
 * Values of the rows of the groups of tables of the roles, kept aside of the widget, which tells them to nobody:
 * a table row that inherits follows the row of its group. The saved layer comes from the server, the current one
 * follows the changes of the rows; the reset of the screen copies the saved layer into the current one.
 */
export class GroupValuesMirror
{
	saved: Layer<string> = new Map();
	current: Layer<string> = new Map();
	// The roles the server told of: a row without a value has none of the rights for them.
	userGroupIds: Set<string> = new Set();
	// The same for the current screen: the roles of the server and the copies of them made since the reset.
	currentUserGroupIds: Set<string> = new Set();
	// Values of the rows of the groups drawn since the reset, for every role: what the widget shows in a new row.
	defaults: Map<string, string[]> = new Map();

	/**
	 * Takes the roles as the template passes them (a list with lists of values) or as the widget hands them back
	 * after the save (a map of roles with maps of values).
	 */
	loadSaved(userGroups: Array<Object> | Map<string, Object> | Object): void
	{
		const saved = new Map();
		const userGroupIds = new Set();
		for (const userGroup of toList(userGroups))
		{
			if (!userGroup)
			{
				continue;
			}

			userGroupIds.add(String(userGroup.id));
			for (const accessRight of toList(userGroup.accessRights))
			{
				if (!isGroupRowId(accessRight?.id))
				{
					continue;
				}

				const key = layerKey(userGroup.id, accessRight.id);
				const values = saved.get(key) ?? [];
				// a row repeated in the list adds its values to the previous one
				for (const value of getRowValues(accessRight))
				{
					if (!values.includes(value))
					{
						values.push(value);
					}
				}
				saved.set(key, values);
			}
		}

		this.saved = saved;
		this.userGroupIds = userGroupIds;
	}

	resetToSaved(): void
	{
		this.current = cloneLayer(this.saved);
		this.currentUserGroupIds = new Set(this.userGroupIds);
		this.defaults = new Map();
	}

	/**
	 * The values of the row of a group for a role; a role known to the screen without a value of the row has none
	 * of the rights. The other rows of a role the screen made itself, a copy for one, are not known: null.
	 * A row of a group drawn on the screen has its default values for any role until the role changes them.
	 */
	get(userGroupId: string, groupRightId: string): ?string[]
	{
		const values: ?string[] = this.current.get(layerKey(userGroupId, groupRightId))
			?? this.defaults.get(String(groupRightId))
		;
		if (values)
		{
			return [...values];
		}

		return this.currentUserGroupIds.has(String(userGroupId)) ? [] : null;
	}

	set(userGroupId: string, groupRightId: string, values: Iterable<string>): void
	{
		this.current.set(layerKey(userGroupId, groupRightId), [...values].map(String));
	}

	/**
	 * A group drawn on the screen starts from its default values: the values a removed group under the same
	 * placeholder had are dropped.
	 */
	setDefault(groupRightId: string, values: Iterable<string>): void
	{
		this.deleteGroup(groupRightId);
		this.defaults.set(String(groupRightId), [...values].map(String));
	}

	// A group taken off the screen before the save: its values are dropped with its default ones.
	deleteGroup(groupRightId: string): void
	{
		for (const key of [...this.current.keys()])
		{
			if (JSON.parse(key)[1] === String(groupRightId))
			{
				this.current.delete(key);
			}
		}

		this.defaults.delete(String(groupRightId));
	}

	/**
	 * A copy of a role gets the current values of the rows of its source; it is not saved, so the saved layer
	 * knows nothing of it.
	 */
	copyUserGroup(sourceUserGroupId: string, userGroupId: string): void
	{
		this.current = copyCurrent(this.current, sourceUserGroupId, userGroupId);
		if (this.currentUserGroupIds.has(String(sourceUserGroupId)))
		{
			this.currentUserGroupIds.add(String(userGroupId));
		}
		else
		{
			this.currentUserGroupIds.delete(String(userGroupId));
		}
	}
}
