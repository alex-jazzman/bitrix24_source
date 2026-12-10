import { PresencePullContract } from 'disk.document-header';

import { syncPresenceFromPull } from '../../../feature/sync-presence/sync-presence';

/** Delivers the roster event to the synchronizer; what the event means is decided there, not here. */
export class PresencePullHandler
{
	getModuleId(): string
	{
		return PresencePullContract.moduleId;
	}

	getMap(): Record<string, (payload: unknown) => void>
	{
		return {
			[PresencePullContract.command]: this.#handleRoster,
		};
	}

	#handleRoster = (payload: unknown): void => {
		syncPresenceFromPull(payload);
	};
}
