import { Event, Loc } from 'main.core';
import { watch } from 'ui.vue3';

import { readGridSettings, type SettingsState } from '../../lib/grid-settings/grid-settings';
import { type GridStore } from '../../model/grid/grid';
import { type GridSettings, type GridSettingsStorage } from '../../model/grid/types';

/** A pause after a change before it is saved: a column dragged or resized changes the grid many times a second. */
const SAVE_DELAY = 500;

/**
 * The settings saved as the page went away wait in the browser until the grid is opened again: the request that
 * saves them races the load of the next page, which may come with the settings before them.
 */
function getPendingKey(gridId: string): string
{
	return `ui.data-grid.settings:${Loc.getMessage('USER_ID') ?? ''}:${gridId}`;
}

/** The settings of the grid saved as the page went away and not yet known to have reached the storage. */
export function takePendingSettings(gridId: string): GridSettings | null
{
	try
	{
		const pending = window.localStorage.getItem(getPendingKey(gridId));

		return pending ? JSON.parse(pending) as GridSettings : null;
	}
	catch
	{
		return null;
	}
}

function setPendingSettings(gridId: string, settings: string | null): void
{
	try
	{
		if (settings === null)
		{
			window.localStorage.removeItem(getPendingKey(gridId));
		}
		else
		{
			window.localStorage.setItem(getPendingKey(gridId), settings);
		}
	}
	catch
	{
		// A browser without the storage loses only the change of the last moment before the page went away.
	}
}

export function getSettingsState(grid: GridStore): SettingsState
{
	return {
		columns: grid.columns,
		hiddenColumnIds: grid.hiddenColumnIds,
		pinnedColumnIds: grid.pinnedColumnIds,
		columnWidths: grid.columnWidths,
		sort: grid.sort,
		pageSize: grid.pageSize,
		grouping: grid.grouping,
		collapsedGroupKeys: grid.collapsedGroupKeys,
		isTree: grid.isTree,
	};
}

/**
 * Keeps what the user sets up in a grid: every change of the settings is saved a moment after it, and the one
 * not saved yet goes with the page being left. A save that failed is tried again with the next change.
 */
export class SettingsKeeper
{
	#gridId: string;
	#storage: GridSettingsStorage;
	#grid: GridStore;
	#defaults: SettingsState;
	/** The settings last sent to the storage, to tell a change from a return to them. */
	#saved: string;
	/**
	 * The settings the storage answered it has: a request still on its way as the page goes away is cut short,
	 * so the page sends what the storage has not answered for.
	 */
	#confirmed: string;
	/**
	 * The requests to the storage, one after another: the server keeps whatever comes last, so a save slower than
	 * the next one would put the settings before it back, and a save behind a reset would bring them back.
	 */
	#requests: Promise<void> = Promise.resolve();
	/** The settings waiting for their turn: of the changes made during a request only the last one is sent. */
	#queued: string | null = null;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#stopWatch: (() => void) | null = null;

	constructor(gridId: string, storage: GridSettingsStorage, grid: GridStore, defaults: SettingsState)
	{
		this.#gridId = gridId;
		this.#storage = storage;
		this.#grid = grid;
		this.#defaults = defaults;
		this.#saved = this.#read();
		this.#confirmed = this.#saved;
	}

	/**
	 * `pending` are the settings saved as the page went away: they are on the grid already and still go to the
	 * storage, which may not have them.
	 */
	start(pending: GridSettings | null = null): void
	{
		this.#saved = this.#read();
		this.#confirmed = pending ? '' : this.#saved;
		if (pending)
		{
			void this.#save(this.#saved);
		}

		this.#stopWatch = watch((): string => this.#read(), (settings: string): void => this.#schedule(settings));
		Event.bind(window, 'pagehide', this.#handlePageHide);
	}

	/**
	 * Forgets the settings: the grid goes back to the one of the code, which has none. A save on its way is done
	 * first, and one waiting for its turn is not sent.
	 */
	async reset(): Promise<void>
	{
		this.#cancel();
		this.#queued = null;
		setPendingSettings(this.#gridId, null);
		const none = JSON.stringify({});
		this.#saved = none;
		const reset = this.#requests.then(async (): Promise<void> => {
			await this.#storage.reset(this.#gridId);
			this.#confirmed = none;
		});
		this.#requests = reset.catch((): void => {});
		await reset;
	}

	/** A change not saved yet is saved now: the grid is going away. */
	stop(): void
	{
		this.#stopWatch?.();
		this.#stopWatch = null;
		Event.unbind(window, 'pagehide', this.#handlePageHide);
		this.#cancel();
		const settings = this.#read();
		if (settings !== this.#saved)
		{
			void this.#save(settings);
		}
	}

	#read(): string
	{
		return JSON.stringify(readGridSettings(getSettingsState(this.#grid), this.#defaults));
	}

	#schedule(settings: string): void
	{
		this.#cancel();
		if (settings !== this.#saved)
		{
			this.#timer = setTimeout((): void => {
				this.#timer = null;
				void this.#save(settings);
			}, SAVE_DELAY);
		}
	}

	#cancel(): void
	{
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
	}

	#save(settings: string): Promise<void>
	{
		this.#saved = settings;
		this.#queued = settings;
		this.#requests = this.#requests.then((): Promise<void> => this.#sendQueued());

		return this.#requests;
	}

	async #sendQueued(): Promise<void>
	{
		const settings = this.#queued;
		if (settings === null)
		{
			// A request before this one sent them already, or a reset came.
			return;
		}

		this.#queued = null;
		try
		{
			await this.#storage.save(this.#gridId, JSON.parse(settings) as GridSettings);
			this.#confirmed = settings;
			if (this.#saved === settings)
			{
				setPendingSettings(this.#gridId, null);
			}
		}
		catch
		{
			if (this.#saved === settings)
			{
				this.#saved = this.#confirmed;
			}
		}
	}

	// The change of the moment before is not seen by the watcher yet, and a save on its way is cut short with the
	// page: the settings themselves and the answers of the storage tell what is to save.
	#handlePageHide = (): void => {
		this.#cancel();
		const settings = this.#read();
		if (settings === this.#confirmed)
		{
			return;
		}

		// The page sends the last settings itself: a request on its way may still reach the server after them,
		// and the settings kept in the browser are put back when the grid is opened again.
		this.#queued = null;
		this.#saved = settings;
		setPendingSettings(this.#gridId, settings);
		const parsed = JSON.parse(settings) as GridSettings;
		if (this.#storage.saveOnLeave)
		{
			this.#storage.saveOnLeave(this.#gridId, parsed);
		}
		else
		{
			void this.#storage.save(this.#gridId, parsed).catch(() => {});
		}
	};
}
