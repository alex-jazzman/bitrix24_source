import { HttpClient, Loc, Type } from 'main.core';

import { type GridSettings, type GridSettingsStorage, type LegacyGrid } from '../../../model/grid/types';

const CONTROLLER = 'ui.datagrid.settings';

const SAVE_URL = `/bitrix/services/main/ajax.php?action=${CONTROLLER}.save`;

type SettingsDto = { settings: GridSettings | null } | null;

/** The old grid with the columns of the new one, for the controller to carry the view of the user over by. */
export type LegacyGridRequest = LegacyGrid & {
	/** The ids of the columns in the order of the code. */
	columns: string[],
	sortable: string[],
	/** The columns the code hides. */
	hidden: string[],
};

function getSaveForm(gridId: string, settings: GridSettings): FormData
{
	const form = new FormData();
	form.append('gridId', gridId);
	form.append('settings', JSON.stringify(settings));
	form.append('sessid', Loc.getMessage('bitrix_sessid') ?? '');

	return form;
}

/**
 * The settings of the user in the user options of the portal, through the controller of ui: every grid keeps its
 * own by its id, whatever its rows come from.
 */
export class ControllerSettingsStorage implements GridSettingsStorage
{
	#legacyGrid: LegacyGridRequest | null;

	/**
	 * @param legacyGrid the grid of main.ui.grid the controller carries the view of the user over from, once,
	 *   as it gives the settings
	 */
	constructor(legacyGrid: LegacyGridRequest | null = null)
	{
		this.#legacyGrid = legacyGrid;
	}

	async load(gridId: string): Promise<GridSettings | null>
	{
		const data = this.#legacyGrid ? { gridId, legacyGrid: this.#legacyGrid } : { gridId };
		const dto = await HttpClient.action<SettingsDto>(`${CONTROLLER}.get`, { data });

		return dto?.settings ?? null;
	}

	/**
	 * A request that outlives the page: a save sent a moment before the page is left would be cut short with it,
	 * and the browser would tell of a failed request. The token goes as a field of the form, as for a beacon.
	 */
	async save(gridId: string, settings: GridSettings): Promise<void>
	{
		const response = await fetch(SAVE_URL, {
			method: 'POST',
			body: getSaveForm(gridId, settings),
			credentials: 'same-origin',
			keepalive: true,
		});
		const result = await response.json() as { status?: string };
		if (result?.status !== 'success')
		{
			throw new Error(`${CONTROLLER}.save answered with ${result?.status ?? response.status}`);
		}
	}

	/** A request of a page being left may be cut short: the browser sends a beacon to its end. */
	saveOnLeave(gridId: string, settings: GridSettings): void
	{
		const sent = Type.isFunction(navigator.sendBeacon) && navigator.sendBeacon(SAVE_URL, getSaveForm(gridId, settings));
		if (!sent)
		{
			void this.save(gridId, settings).catch(() => {});
		}
	}

	async reset(gridId: string): Promise<void>
	{
		await HttpClient.action(`${CONTROLLER}.reset`, { data: { gridId } });
	}
}
