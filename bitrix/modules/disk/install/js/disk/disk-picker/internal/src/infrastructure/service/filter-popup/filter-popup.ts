import { Reflection, Type } from 'main.core';

// The settings popup of the picker's own main.ui.filter, reached through main at call time.
// Every member is optional: an older or a missing main ends up on the master path, never in a throw.

type FilterManager = {
	getById?: (filterId: string) => unknown,
};

type StandardFilter = {
	closePopup?: () => void,
};

type RegisteredPopup = {
	getId?: () => unknown,
	isShown?: () => unknown,
	getZindex?: () => unknown,
};

type PopupRegistry = {
	getPopups?: () => unknown,
};

// The popup keeps the id of the search container in the registry in both editions;
// only its node is renamed to `_filter_popup` by the modern one.
const REGISTRY_ID_SUFFIX = '_search_container';

function getFilterById(filterId: string): StandardFilter | null
{
	const manager = Reflection.getClass('BX.Main.filterManager') as FilterManager | null;
	if (!manager || !Type.isFunction(manager.getById))
	{
		return null;
	}

	const filter = manager.getById(filterId);

	return Type.isObject(filter) ? filter as StandardFilter : null;
}

export function closeFilterPopupById(filterId: string): boolean
{
	if (filterId === '')
	{
		return false;
	}

	const filter = getFilterById(filterId);
	if (!filter || !Type.isFunction(filter.closePopup))
	{
		return false;
	}

	filter.closePopup();

	return true;
}

function listShownPopups(): Array<{ id: unknown, zIndex: number }>
{
	const registry = Reflection.getClass('BX.Main.PopupManager') as PopupRegistry | null;
	if (!registry || !Type.isFunction(registry.getPopups))
	{
		return [];
	}

	const popups = registry.getPopups();
	if (!Type.isArray(popups))
	{
		return [];
	}

	const shown: Array<{ id: unknown, zIndex: number }> = [];
	for (const popup of popups as unknown[])
	{
		if (!Type.isObject(popup))
		{
			continue;
		}

		const { getId, isShown, getZindex } = popup as RegisteredPopup;
		if (!Type.isFunction(getId) || !Type.isFunction(isShown) || !Type.isFunction(getZindex))
		{
			continue;
		}

		if (isShown.call(popup))
		{
			shown.push({ id: getId.call(popup), zIndex: Number(getZindex.call(popup)) });
		}
	}

	return shown;
}

export function hasLayerAboveFilterPopup(filterId: string): boolean
{
	if (filterId === '')
	{
		return false;
	}

	const registryId = `${filterId}${REGISTRY_ID_SUFFIX}`;
	const shown = listShownPopups();
	const filterPopup = shown.find((popup) => popup.id === registryId);
	if (!filterPopup)
	{
		return false;
	}

	return shown.some((popup) => popup.id !== registryId && popup.zIndex > filterPopup.zIndex);
}
