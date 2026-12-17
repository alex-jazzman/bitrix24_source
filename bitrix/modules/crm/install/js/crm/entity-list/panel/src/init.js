import { ProgressBarRepository } from 'crm.autorun';
import { Extension, Reflection, Type } from 'main.core';
import { type SettingsCollection } from 'main.core.collections';
import { Router } from './event/router';
import { OpenDuplicateSearch } from './event/handlers/open-duplicate-search';

import './event/handlers-registry';

const routers: Map<string, Router> = new Map();
const onboardingCleanups: Map<string, () => void> = new Map();

function getGroupActionMenu(target: HTMLElement): any
{
	return BX.Main?.dropdownManager?.getById?.(target.id)?.menu
		?? BX.PopupMenu?.getMenuById?.(`${target.id}_menu`)
		?? null
	;
}

function getGroupActionTarget(gridId: string): HTMLElement | null
{
	const grid = BX.Main?.gridManager?.getInstanceById(gridId);
	const dropdowns = grid?.getActionsPanel?.()?.getDropdowns?.();
	if (!dropdowns)
	{
		return null;
	}

	const targetId = `group_action_${gridId}_control`;
	const target = document.getElementById(targetId);
	if (!Type.isElementNode(target))
	{
		return null;
	}

	const entries = Type.isArray(dropdowns) ? dropdowns : Object.values(dropdowns);
	const isDropdown = entries.some((dropdown) => {
		const element = dropdown?.getContainer?.() ?? dropdown?.getNode?.() ?? dropdown;

		return element === target || dropdown?.id === targetId;
	});
	if (!isDropdown)
	{
		return null;
	}

	try
	{
		const items = JSON.parse(target.getAttribute('data-items') ?? '[]');

		return Type.isArray(items) && items.some((item) => item?.VALUE === 'find_duplicates')
			? target
			: null
		;
	}
	catch
	{
		return null;
	}
}

function registerGroupActionAha(
	gridId: string,
	entityTypeId: number,
	grid: BX.Main.grid,
	progressBarRepo: ProgressBarRepository,
	settings: SettingsCollection,
	state: { target: HTMLElement | null, onboarding: any },
): void
{
	const target = getGroupActionTarget(gridId);
	if (!target)
	{
		return;
	}

	state.target = target;
	const onboardingClass = Reflection.getClass('BX.Crm.DuplicateSearchOnboarding');
	if (!onboardingClass?.getInstance)
	{
		return;
	}
	state.onboarding = onboardingClass.getInstance();

	const isAvailable = (): boolean => (
		settings?.get('duplicateSearchAvailable') === true
		&& !(settings?.get('legacyDuplicateSearchEntityTypeIds') ?? []).includes(entityTypeId)
		&& getGroupActionTarget(gridId) !== null
	);

	state.onboarding.registerAha({
		gridId,
		source: 'group-actions',
		target,
		isAvailable,
		isMenuOpen: (): boolean => {
			const menu = getGroupActionMenu(target);

			return menu?.isShown() === true;
		},
		openSearch: async (): Promise<void> => {
			const handler = new OpenDuplicateSearch({ entityTypeId });
			handler.injectDependencies(progressBarRepo, settings);
			await handler.execute(grid, [], true);
		},
	});
}

function observeGroupActionAha(
	gridId: string,
	entityTypeId: number,
	grid: BX.Main.grid,
	progressBarRepo: ProgressBarRepository,
	settings: SettingsCollection,
): void
{
	onboardingCleanups.get(gridId)?.();

	const state: { target: HTMLElement | null, onboarding: any } = { target: null, onboarding: null };
	let observer: MutationObserver | null = null;
	let frameId = 0;
	const onPopupShow = (event): void => {
		const target = state.target;
		const popup = event.getTarget();
		if (!target || !popup)
		{
			return;
		}

		const menuId = `${target.id}_menu`;
		const menu = getGroupActionMenu(target);
		const popupWindow = menu?.getPopupWindow();
		if (
			popup === popupWindow
			|| popup.getId?.() === popupWindow?.getId()
			|| popup.getId?.() === `menu-popup-${menuId}`
		)
		{
			state.onboarding?.onMenuOpen(gridId, 'group-actions');
		}
	};

	const cleanup = (): void => {
		if (frameId > 0)
		{
			cancelAnimationFrame(frameId);
		}
		observer?.disconnect();
		state.target = null;
		state.onboarding = null;
		BX.Event.EventEmitter.unsubscribe('BX.Main.Popup:onShow', onPopupShow);
		if (onboardingCleanups.get(gridId) === cleanup)
		{
			onboardingCleanups.delete(gridId);
		}
	};

	onboardingCleanups.set(gridId, cleanup);
	BX.Event.EventEmitter.subscribe('BX.Main.Popup:onShow', onPopupShow);
	frameId = requestAnimationFrame(() => {
		frameId = 0;
		if (onboardingCleanups.get(gridId) !== cleanup)
		{
			return;
		}

		const register = (): void => registerGroupActionAha(
			gridId,
			entityTypeId,
			grid,
			progressBarRepo,
			settings,
			state,
		);
		register();

		const root = document.getElementById(gridId);
		if (root && typeof MutationObserver !== 'undefined')
		{
			observer = new MutationObserver(register);
			observer.observe(root, {
				attributes: true,
				attributeFilter: ['class', 'data-items', 'hidden', 'style'],
				childList: true,
				subtree: true,
			});
		}
	});
}

export function dispose(gridId: string): void
{
	onboardingCleanups.get(gridId)?.();
	const router = routers.get(gridId);
	router?.stopListening();
	if (router)
	{
		routers.delete(gridId);
	}
	Router.setSelectedIdsFilter(gridId, null);
	OpenDuplicateSearch.destroyItem(gridId);
}

/**
 * @memberOf BX.Crm.EntityList.Panel
 */
export function init({ gridId, progressBarContainerId, entityTypeId }): void
{
	if (!Type.isStringFilled(gridId))
	{
		console.error('entity list panel gridId is empty');

		return;
	}

	OpenDuplicateSearch.destroyItem(gridId);
	onboardingCleanups.get(gridId)?.();

	const progressBarContainer = document.getElementById(progressBarContainerId);
	if (!Type.isElementNode(progressBarContainer))
	{
		console.error(`entity list panel progress bar container not found: ${progressBarContainerId}`);

		return;
	}

	const progressBarRepo = new ProgressBarRepository(progressBarContainer, gridId);
	OpenDuplicateSearch.restoreItem(gridId, progressBarRepo.getOrCreateProgressBarContainer(gridId));

	const settings = Extension.getSettings('crm.entity-list.panel');

	const eventRouter = new Router(gridId, progressBarRepo, settings);
	const grid = BX.Main.gridManager?.getInstanceById(gridId);
	if (Type.isInteger(entityTypeId) && entityTypeId > 0 && grid)
	{
		observeGroupActionAha(gridId, entityTypeId, grid, progressBarRepo, settings);
	}

	// the working router is dropped only once its replacement stands: a panel left without one
	// swallows every command of its grid
	routers.get(gridId)?.stopListening();

	eventRouter.startListening();

	routers.set(gridId, eventRouter);
}
