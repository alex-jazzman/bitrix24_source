import { Event, Loc, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import {
	prepareBatch,
	confirmAndStart as startConfirmedBatch,
	stopBatch,
	disposeBatch,
} from '../feature/restore-exclusion-batch/restore-exclusion-batch';
import { ExclusionList } from '../model/exclusion-list/exclusion-list';
import {
	activateExclusionBatch,
	finishExclusionBatch,
	hasActiveExclusionBatch,
	isActiveExclusionBatch,
} from './exclusion-grid-operation';
import { searchService } from '../infrastructure/service/search/search';
import { readExclusionGridFilter } from './exclusion-grid-filter';
import { renderExclusionBatchStatus, type ExclusionBatchSnapshot } from './exclusion-grid-status';

let initialized = false;

type BxApi = {
	addCustomEvent?: (
		target: Window,
		eventName: string,
		handler: (gridData: unknown, args: GridRequestArgs) => void,
	) => void,
	Main?: {
		gridManager?: {
			reload: (id: string) => void,
			getInstanceById: (id: string) => GridInstance | null,
		},
	},
	UI?: { Notification?: { Center?: { notify: (options: { content: string }) => void } } },
};

type GridInstance = {
	getRows: () => { getSelectedIds: () => Array<string | number> },
	getActionsPanel: () => { getForAllCheckbox: () => { checked: boolean } | null } | null,
	reloadTable: (method: 'POST', data: Record<string, unknown>) => void,
};

type GridRequestArgs = { gridId?: string, data?: Record<string, unknown> };

function getSearchInput(): HTMLInputElement | null
{
	return document.querySelector<HTMLInputElement>('.main-ui-filter-search-filter');
}

function getGridContext(): { gridId: string, entityTypeId: number } | null
{
	const entityTypeId = Number(new URLSearchParams(window.location.search).get('entityTypeId'));
	if (!Number.isInteger(entityTypeId) || entityTypeId <= 0)
	{
		return null;
	}

	return {
		gridId: `CRM_DUPLICATE_SEARCH_EXCLUSIONS_${entityTypeId}`,
		entityTypeId,
	};
}

function getBatchSelection(): {
	gridId: string,
	entityTypeId: number,
	all: boolean,
	entityIds: number[],
	filter: { entityId?: number, name?: string },
} | null
{
	const context = getGridContext();
	if (context === null)
	{
		return null;
	}
	const { gridId, entityTypeId } = context;

	const bx = (window as unknown as { BX?: BxApi }).BX;
	const grid = bx?.Main?.gridManager?.getInstanceById(gridId);
	const all = grid?.getActionsPanel()?.getForAllCheckbox()?.checked === true;
	const entityIds = (grid?.getRows().getSelectedIds() ?? [])
		.map(Number)
		.filter((id) => Number.isSafeInteger(id) && id > 0);
	if (!all && entityIds.length === 0)
	{
		return null;
	}
	const filter = readExclusionGridFilter(document.getElementById(gridId));
	if (filter === null)
	{
		return null;
	}

	return {
		gridId,
		entityTypeId,
		all,
		entityIds,
		filter,
	};
}

function renderBatchStatus(
	gridId: string,
	model: ExclusionList,
	active: boolean,
	stopping: boolean = false,
): void
{
	const stop = (): void => {
		renderBatchStatus(gridId, model, true, true);
		void stopBatch(model).catch(() => {
			if (!isActiveExclusionBatch(model))
			{
				return;
			}
			notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
			renderBatchStatus(gridId, model, true);
		});
	};
	renderExclusionBatchStatus(
		gridId,
		(model.batchSnapshot ?? null) as ExclusionBatchSnapshot | null,
		active,
		stop,
		stopping,
	);
}

function notify(message: string): void
{
	const bx = (window as unknown as { BX?: BxApi }).BX;
	bx?.UI?.Notification?.Center?.notify({ content: message });
}

async function restoreSelected(): Promise<void>
{
	if (hasActiveExclusionBatch())
	{
		return;
	}

	const selection = getBatchSelection();
	if (selection === null)
	{
		return;
	}

	const bx = (window as unknown as { BX?: BxApi }).BX;
	const model = new ExclusionList();
	model.query = {
		...model.query,
		filter: selection.filter,
	};
	model.selectionMode = selection.all ? 'all' : 'page';
	model.selectedPageIds = new Set(selection.entityIds);
	activateExclusionBatch(model);

	try
	{
		const outcome = await prepareBatch(model, selection.entityTypeId, selection.gridId, {
			containerId: selection.gridId,
			onUpdate: () => {
				if (isActiveExclusionBatch(model))
				{
					renderBatchStatus(selection.gridId, model, true);
				}
			},
			onTerminal: () => {
				if (!finishExclusionBatch(model))
				{
					return;
				}
				renderBatchStatus(selection.gridId, model, false);
				bx?.Main?.gridManager?.reload(selection.gridId);
			},
		});
		const result = outcome as { type?: string, count?: number };
		if (result.type === 'confirmation')
		{
			showConfirmAll(model, result.count ?? 0, selection.gridId);
		}
		else if (result.type === 'stopped')
		{
			// stopBatch owns terminal handling; keep its state and callbacks until cancellation settles.
		}
		else if (result.type !== 'started')
		{
			finishExclusionBatch(model);
			await disposeBatch(model);
			if (result.type === 'error')
			{
				notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
			}
		}
	}
	catch
	{
		finishExclusionBatch(model);
		await disposeBatch(model);
		notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
	}
}

function showConfirmAll(model: ExclusionList, count: number, gridId: string): void
{
	const messageBox = MessageBox.create({
		title: Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TITLE') ?? '',
		message: Text.encode((Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TEXT') ?? '')
			.replace('#COUNT#', String(count))),
		yesCaption: Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM') ?? '',
		cancelCaption: Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_CANCEL') ?? '',
		buttons: MessageBoxButtons.YES_CANCEL,
		useAirDesign: true,
		onYes: (): boolean => {
			const started = startConfirmedBatch(model) as { type?: string };
			if (started.type !== 'started')
			{
				void stopBatch(model).catch(() => {});
				notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
			}

			return true;
		},
		onCancel: (): boolean => {
			void stopBatch(model).catch(() => {
				notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
				renderBatchStatus(gridId, model, true);
			});

			return true;
		},
	});
	messageBox.show();
}

if (!initialized)
{
	initialized = true;
	const bxApi = (window as unknown as { BX?: BxApi }).BX;
	bxApi?.addCustomEvent?.(window, 'Grid::beforeRequest', (_gridData: unknown, args: GridRequestArgs): void => {
		const context = getGridContext();
		const searchInput = getSearchInput();
		const requestData = args.data;
		if (context === null || !searchInput || args?.gridId !== context.gridId || !requestData)
		{
			return;
		}

		requestData.FIND = searchInput.value;
	});
	Event.bind(document, 'keydown', (event: KeyboardEvent): void => {
		const target = event.target;
		if (
			!(target instanceof HTMLInputElement)
			|| !target.matches('.main-ui-filter-search-filter')
			|| event.key !== 'Enter'
		)
		{
			return;
		}

		event.preventDefault();
		const context = getGridContext();
		if (context === null)
		{
			return;
		}

		bxApi?.Main?.gridManager?.getInstanceById(context.gridId)?.reloadTable('POST', { FIND: target.value });
	});
	EventEmitter.subscribe('CRM:DuplicateSearchExclusions:restoreSelected', () => {
		void restoreSelected();
	});
	Event.bind(document, 'click', async (event: MouseEvent): Promise<void> => {
		const target = event.target;
		if (!(target instanceof Element))
		{
			return;
		}

		const button = target.closest<HTMLButtonElement>('[data-role="crm-duplicate-search-exclusion-restore"]');
		if (!button || button.disabled)
		{
			return;
		}

		const entityId = Number(button.dataset.entityId);
		const entityTypeId = Number(button.dataset.entityTypeId);
		const gridId = button.dataset.gridId;
		if (!Number.isInteger(entityId) || entityId <= 0 || !Number.isInteger(entityTypeId) || entityTypeId <= 0)
		{
			return;
		}

		button.disabled = true;
		try
		{
			await searchService.restoreExclusion(entityTypeId, entityId);
			const bx = (window as unknown as { BX?: BxApi }).BX;
			if (gridId)
			{
				bx?.Main?.gridManager?.reload(gridId);
			}
			notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORED') ?? '');
		}
		catch
		{
			button.disabled = false;
			notify(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED') ?? '');
		}
	});
}
