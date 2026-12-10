import { Reflection, Text, Type } from 'main.core';

import { type EntryContext } from '../submitted-item/submitted-item';

/**
 * Every list of one smart process begins with this: the list of the section and the list of the
 * relation tab come from one component, which adds the funnel and the parent after the type. The
 * module builds the identifier the same way on the server - `Bitrix\Crm\Component\EntityList\GridId`.
 */
const GRID_ID_PREFIX = 'crm-type-item-list-';

const GRID_MANAGER_PREFIX = 'main_grid_';

type GridInstance = { reload?: () => void };

type GridRegistration = { id?: unknown, instance?: GridInstance };

type GridManager = { data?: GridRegistration[] };

type KanbanBoard = {
	getData?: () => { entityTypeInt?: number | string },
	reload?: () => void,
};

type KanbanGrid = { getInstance?: () => KanbanBoard | null };

export type PageReload = () => void;

/**
 * The item created by the form appears where the card would have left it: in the list of the section,
 * in the column of the kanban the employee pressed the plus of, or in the relation tab of the parent.
 *
 * The catalog of processes shows no items at all, so the page the form was opened over stays as it
 * is - the employee came there to start a process, not to look at what it created.
 */
export class RefreshSurface
{
	#reloadPage: PageReload;

	constructor(reloadPage: PageReload = (): void => window.location.reload())
	{
		this.#reloadPage = reloadPage;
	}

	execute(entityTypeId: number, context: EntryContext): void
	{
		if (RefreshSurface.#refreshBoard(entityTypeId) || RefreshSurface.#reloadLists(entityTypeId))
		{
			return;
		}

		// an entry point inside CRM always names the place it was pressed in, and the catalog never
		// does: a page that knows the place but shows no list of ours is refreshed whole
		if (Object.keys(context).length > 0)
		{
			this.#reloadPage();
		}
	}

	/**
	 * A successful submission may contain several items, so reload the board once when its type matches.
	 */
	static #refreshBoard(entityTypeId: number): boolean
	{
		const board = (Reflection.getClass('BX.CRM.Kanban.Grid') as KanbanGrid | null)?.getInstance?.() ?? null;
		if (
			board === null
			|| !Type.isFunction(board.reload)
			|| Text.toInteger(board.getData?.().entityTypeInt) !== entityTypeId
		)
		{
			return false;
		}

		board.reload();

		return true;
	}

	static #reloadLists(entityTypeId: number): boolean
	{
		const manager = Reflection.getClass('BX.Main.gridManager') as GridManager | null;
		const registered = Type.isArray(manager?.data) ? manager.data : [];

		const own = registered.filter((registration: GridRegistration) => {
			return RefreshSurface.#belongsToType(registration?.id, entityTypeId);
		});

		own.forEach((registration: GridRegistration) => registration.instance?.reload?.());

		return own.length > 0;
	}

	static #belongsToType(gridId: unknown, entityTypeId: number): boolean
	{
		if (!Type.isStringFilled(gridId))
		{
			return false;
		}

		const own = `${GRID_ID_PREFIX}${entityTypeId}`;
		const id = (gridId as string).replace(GRID_MANAGER_PREFIX, '');
		if (!id.startsWith(own))
		{
			return false;
		}

		// the identifier of another smart process may begin with this one: 5475 and 54756
		const rest = id.slice(own.length);

		return rest === '' || !/^\d/.test(rest);
	}
}
