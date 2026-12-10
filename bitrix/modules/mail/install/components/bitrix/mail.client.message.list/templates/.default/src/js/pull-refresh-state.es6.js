import { Type } from 'main.core';

export function createPullRefreshBuffer()
{
	return {
		mailboxes: new Map(),
		counters: false,
		grid: false,
		readyCounters: null,
	};
}

export function bufferPullRefresh(buffer, command, params, isMailboxAvailable)
{
	const state = buffer;
	if (command === 'counters_updated')
	{
		state.counters = true;

		return;
	}

	const mailboxId = Number(params.mailboxId);
	if (!isMailboxAvailable(mailboxId))
	{
		return;
	}

	const directories = state.mailboxes.get(mailboxId) || new Set();
	if (Type.isString(params.dir))
	{
		directories.add(params.dir);
	}
	state.mailboxes.set(mailboxId, directories);
	state.counters = true;
}

export function bufferSyncUiRefresh(buffer, mailboxId, isMailboxAvailable)
{
	const state = buffer;
	if (!isMailboxAvailable(mailboxId))
	{
		return false;
	}

	state.counters = true;
	state.grid = true;

	return true;
}

export function applyReadyCounters(buffer, canApply, apply)
{
	const state = buffer;
	if (state.readyCounters === null || !canApply())
	{
		return false;
	}

	try
	{
		apply(state.readyCounters);
		state.readyCounters = null;

		return true;
	}
	catch
	{
		return false;
	}
}

export function shouldSchedulePullRefreshFallback(buffer, pendingSince)
{
	return pendingSince !== null && (
		buffer.mailboxes.size > 0
		|| buffer.counters
		|| buffer.grid
		|| buffer.readyCounters !== null
	);
}

export function getPullRefreshScope({ scheduled, allMail, favorites, filtered })
{
	if (scheduled)
	{
		return 'scheduled';
	}

	return allMail || favorites || filtered ? 'aggregate' : 'physical';
}

export function getPullRefreshContextKey(mailboxIds, folder, scope)
{
	return `${[...mailboxIds].join(',')}:${folder}:${scope}`;
}

export function hasPullRefreshListInvalidation(buffer)
{
	return buffer.grid || buffer.mailboxes.size > 0;
}

export function markPullRefreshContextChanged(buffer, hasInFlightListInvalidation)
{
	const state = buffer;
	state.counters = true;
	state.grid ||= hasPullRefreshListInvalidation(state) || hasInFlightListInvalidation;
}

export function shouldReloadPullRefreshGrid(buffer, context)
{
	if (buffer.grid)
	{
		return true;
	}

	if (context.scope === 'scheduled')
	{
		return false;
	}

	if (context.scope === 'aggregate')
	{
		return buffer.mailboxes.size > 0;
	}

	return [...buffer.mailboxes.values()].some((directories) => directories.has(context.folder));
}
