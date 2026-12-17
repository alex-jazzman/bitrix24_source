import { Runtime } from 'main.core';

import { Messenger } from 'im.public';

// The lazy resource behind the port of the chat panel: one embedded application of the messenger for the
// life of the page. The facade is light and imported statically -- a static import is how the build learns
// of a dependency at all; the application is heavy and loaded on the first chat asked for.

// The launch looks the class up by the camelCase name and would ask for a directory without the dash, so
// the extension is loaded by its own name before the launch.
const APPLICATION_EXTENSION = 'im.v2.application.integration.sync-calls';

const APPLICATION_NAME = 'syncCalls';

// The refusal names the dialog it belongs to: a load answers later than the show that asked for it, and by
// then the channel may belong to the show that replaced it.
export type SyncCallsApplicationLoadRefusal = (dialogId: string, error: unknown) => void;

export type SyncCallsApplicationMountPayload = {
	rootContainer: HTMLElement;
	dialogId: string;
	onLoadRefused: SyncCallsApplicationLoadRefusal;
};

export type SyncCallsApplicationChangeDialogPayload = {
	dialogId: string;
	onLoadRefused: SyncCallsApplicationLoadRefusal;
};

export type SyncCallsApplication = {
	mount: (payload: SyncCallsApplicationMountPayload) => Promise<unknown>;
	// false when nothing is mounted: the node to mount into is known to the caller alone
	changeDialog: (payload: SyncCallsApplicationChangeDialogPayload) => boolean;
	unmount: () => void;
};

export type SyncCallsApplicationResource = () => Promise<SyncCallsApplication>;

function startSyncCallsApplication(): Promise<SyncCallsApplication>
{
	return Runtime.loadExtension(APPLICATION_EXTENSION).then((): Promise<SyncCallsApplication> => {
		// The facade types every embedded application by render() alone, and ours answers with mount() and
		// unmount(); the shapes do not overlap, so the cast goes through unknown.
		return Messenger.initApplication(APPLICATION_NAME) as unknown as Promise<SyncCallsApplication>;
	});
}

/**
 * Hands out one and the same application however many times it is asked for. The promise is kept and not
 * its result, so two presses at once raise one application. A failed start is forgotten: the reader is
 * told to try later, and a later press has to try anew. A resource belongs to one page -- the port built
 * over it keeps the node its chat stands in.
 */
export function createSyncCallsApplicationResource(): SyncCallsApplicationResource
{
	let started: Promise<SyncCallsApplication> | null = null;

	return (): Promise<SyncCallsApplication> => {
		if (started === null)
		{
			const starting = startSyncCallsApplication();

			started = starting;
			starting.catch((): void => {
				if (started === starting)
				{
					started = null;
				}
			});
		}

		return started;
	};
}
