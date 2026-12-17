import { Dom, Event, Loc } from 'main.core';

export type ExclusionBatchSnapshot = {
	succeededCount?: number,
	failedCount?: number,
	unprocessedCount?: number,
	preparedCount?: number,
	errors?: { message?: string }[],
};

export function renderExclusionBatchStatus(
	gridId: string,
	snapshot: ExclusionBatchSnapshot | null,
	active: boolean,
	onStop: () => void,
	stopping: boolean = false,
): void
{
	const grid = document.getElementById(gridId);
	const scope = grid?.parentElement;
	if (!grid || !scope)
	{
		return;
	}

	const status = getStatusNode(grid, scope, gridId);
	Dom.clean(status);
	if (!snapshot && active)
	{
		status.append(document.createTextNode(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOADING') ?? ''));
	}
	else
	{
		appendSnapshotContent(status, snapshot, active, stopping);
	}

	if (active)
	{
		appendStopControl(status, onStop, stopping);
	}
}

function getStatusNode(grid: HTMLElement, scope: HTMLElement, gridId: string): HTMLElement
{
	let status = scope.querySelector<HTMLElement>(
		`[data-role="crm-duplicate-search-exclusion-batch-status"][data-grid-id="${gridId}"]`,
	);
	if (status)
	{
		return status;
	}

	status = document.createElement('div');
	status.className = 'crm-duplicate-search-exclusion-batch-status ui-alert ui-alert-default';
	status.dataset.role = 'crm-duplicate-search-exclusion-batch-status';
	status.dataset.gridId = gridId;
	status.setAttribute('role', 'status');
	status.setAttribute('aria-live', 'polite');
	grid.insertAdjacentElement('afterend', status);

	return status;
}

function appendSnapshotContent(
	status: HTMLElement,
	snapshot: ExclusionBatchSnapshot | null,
	active: boolean,
	stopping: boolean,
): void
{
	const succeeded = snapshot?.succeededCount ?? 0;
	const failed = snapshot?.failedCount ?? 0;
	const unprocessed = snapshot?.unprocessedCount ?? snapshot?.preparedCount ?? 0;
	if (active)
	{
		status.append(document.createTextNode((Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_PROGRESS') ?? '')
			.replace('#SUCCEEDED#', String(succeeded))
			.replace('#FAILED#', String(failed))
			.replace('#UNPROCESSED#', String(unprocessed))));
	}
	else
	{
		const summary = document.createElement('div');
		summary.textContent = [
			(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED') ?? '').replace('#COUNT#', String(succeeded)),
			(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED') ?? '').replace('#COUNT#', String(failed)),
			(Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED') ?? '').replace('#COUNT#', String(unprocessed)),
		].join('; ');
		status.append(summary);
	}

	if (stopping)
	{
		status.append(document.createTextNode(` ${Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING') ?? ''}`));
	}

	appendErrors(status, snapshot?.errors ?? []);
}

function appendErrors(status: HTMLElement, errors: { message?: string }[]): void
{
	for (const error of errors)
	{
		const errorNode = document.createElement('div');
		errorNode.textContent = error.message ?? '';
		status.append(errorNode);
	}
}

function appendStopControl(status: HTMLElement, onStop: () => void, stopping: boolean): void
{
	const stop = document.createElement('button');
	stop.type = 'button';
	stop.className = 'ui-btn ui-btn-xs ui-btn-light-border';
	stop.textContent = stopping
		? (Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING') ?? '')
		: (Loc.getMessage('CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOP') ?? '');
	stop.disabled = stopping;
	Event.bind(stop, 'click', onStop);
	status.append(stop);
}
