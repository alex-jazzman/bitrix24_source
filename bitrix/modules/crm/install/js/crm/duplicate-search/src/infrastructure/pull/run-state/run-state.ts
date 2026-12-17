// Transport for EVT-02 (`duplicateSearch.runFinished`). Follows architecture.md § 7: the handler subscribes itself
// once when the extension loads, and the facade (`src/index.ts`) pulls it in with a side-effect import. It used to
// be an instance created by `application/duplicate-search`, which the dependency matrix (architecture.md § 3) does
// not allow — that layer may not import `infrastructure` at all, and nothing else legally can either.
//
// A payload is re-raised on the in-page bus verbatim; whoever cares subscribes to it and decides
// for itself. No business decision lives here — `feature/announce-finish` is where relevance
// (entityTypeId, runId) and the reaction are settled.
import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { QueueManager } from 'pull.queuemanager';
import 'pull.client';
import { type PullClient } from 'pull.client';

import { EventName } from '../../../const/event';
import type { RunFinishedPayload } from '../../../feature/announce-finish/announce-finish';

const MODULE_ID = 'crm';
const COMMAND = 'duplicateSearch.runFinished';

type RunFinishedPullParams = RunFinishedPayload & { eventId?: string };

function subscribe(): void
{
	const pullClient: PullClient = (BX as any).PULL;
	if (!pullClient)
	{
		// `pull` is an optional module the portal may not have installed at all, and this extension
		// loads on every CRM list — a portal without push&pull would otherwise log this on every list
		// page a user visits. Polling and `restore()` do not depend on this file at all, so there is
		// nothing to report.
		return;
	}

	pullClient.subscribe({
		moduleId: MODULE_ID,
		command: COMMAND,
		callback: (params: RunFinishedPullParams) => {
			if (Type.isStringFilled(params.eventId) && QueueManager.eventIds.has(params.eventId))
			{
				return;
			}

			EventEmitter.emit(EventName.RunFinished, params);
		},
	});

	// No `extendWatch(COMMAND)`, unlike the `crm.ai.report-drawer` pull handler this otherwise
	// resembles: EVT-02 is sent addressed to the user (`\Bitrix\Pull\Event::add($userId, ...)`),
	// not through a named tag a client watches — extending a watch for a tag that does not exist on
	// the server is a background request with nothing behind it.
}

subscribe();
