import { Event } from 'main.core';
import { ClientTab, type ClientTabSettings } from './client-tab';
import { EditorSync, LINKS_CHANGED_EVENT } from './editor-sync';

// by grid and owner: every card is its own window, the grids of the cards of one type have the same id
const tabs: Map<string, ClientTab> = new Map();
const tabsByGridId: Map<string, ClientTab> = new Map();
let isUnloadHandlerBound = false;

function makeKey(settings: ClientTabSettings): string
{
	return `${settings.gridId}|${settings.ownerEntityTypeId}|${settings.ownerEntityId}`;
}

function bindUnloadHandler(): void
{
	if (isUnloadHandlerBound)
	{
		return;
	}
	isUnloadHandlerBound = true;

	// a slider removes the frame of the card, and the frame hides its page
	Event.bind(window, 'pagehide', (event: PageTransitionEvent) => {
		if (!event.persisted)
		{
			Manager.destroy();
		}
	});
}

/**
 * @memberOf BX.Crm.ClientTab
 */
const Manager = {
	/**
	 * Called by the template of the list in the mode of a tab every time the grid is drawn.
	 * The second call for the same grid and owner updates the tab and doesn't subscribe it again.
	 */
	init(settings: ClientTabSettings): ?ClientTab
	{
		const normalized = ClientTab.normalizeSettings(settings);
		if (normalized.gridId === '' || normalized.ownerEntityTypeId <= 0 || normalized.ownerEntityId <= 0)
		{
			console.error('crm.client-tab: gridId and owner are required', settings);

			return null;
		}

		const key = makeKey(normalized);
		let tab = tabs.get(key);
		if (tab && !tab.isDestroyed())
		{
			tab.update(settings);
		}
		else
		{
			tab = new ClientTab(settings);
			tabs.set(key, tab);
		}
		tabsByGridId.set(normalized.gridId, tab);

		bindUnloadHandler();

		return tab;
	},

	getByGridId(gridId: string): ?ClientTab
	{
		const tab = tabsByGridId.get(gridId) ?? null;

		return tab && !tab.isDestroyed() ? tab : null;
	},

	/**
	 * Destroys the tabs of the grid, or all the tabs of the window without the grid id.
	 */
	destroy(gridId: ?string = null): void
	{
		for (const [key, tab] of tabs)
		{
			if (gridId === null || tab.getGridId() === gridId)
			{
				tab.destroy();
				tabs.delete(key);
				if (tabsByGridId.get(tab.getGridId()) === tab)
				{
					tabsByGridId.delete(tab.getGridId());
				}
			}
		}
	},
};

export {
	Manager,
	ClientTab,
	EditorSync,
	LINKS_CHANGED_EVENT,
};
