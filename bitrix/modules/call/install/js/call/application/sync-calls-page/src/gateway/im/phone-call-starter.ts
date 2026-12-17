import { Runtime } from 'main.core';

import { Messenger } from 'im.public';

import { Logger } from 'call.adapter.logger';
import { type PhoneCallStarter } from 'call.component.view.sync-calls-page';

import { notifyPhrase } from '../../notification/notify';
import { type PhoneSettings } from '../../sync-calls-page';

// The port of the outgoing call satisfied by the telephony of the messenger. An empty number is turned away
// before anything is loaded; otherwise the core of the messenger is raised, asked whether a call may be
// made and handed the number through the public facade. Nothing of the chat is raised by it.

// hidden, anonymous or never sent
const NO_NUMBER_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_NO_NUMBER';

// the telephony is not connected, or the reader has no right to call
const UNAVAILABLE_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_UNAVAILABLE';

const FAILED_PHRASE_CODE = 'CALL_SYNC_CALLS_PHONE_FAILED';

const LOG_PREFIX = 'SyncCallsPage: phone call';

const CORE_EXTENSION = 'im.v2.application.core';
const PHONE_EXTENSION = 'im.v2.lib.phone';
// The facade ends with the opener found through Reflection and declares no dependency on it: loaded here,
// a missing opener shows as an error and not as silence indistinguishable from a call.
const OPENER_EXTENSION = 'im.v2.lib.opener';

type ExtensionExports = Record<string, unknown>;

type MessengerCore = {
	setApplicationData: (data: Record<string, unknown>) => void;
	ready: () => Promise<unknown>;
};

type MessengerPhoneManager = {
	getInstance: () => { canCall: () => boolean };
};

export type ImPhoneCallStarterOptions = {
	// read by the phone manager of the messenger, under the names it knows them by
	phoneSettings: PhoneSettings;
	// the unit suite hands doubles of the extensions in
	loadExtension?: (extension: string) => Promise<ExtensionExports>;
	startPhoneCall?: (phoneNumber: string) => Promise<unknown>;
};

// The promise of the work stays visible for the unit suite; the view waits for nothing.
export type ImPhoneCallStarter = PhoneCallStarter & {
	start: (phoneNumber: string | null) => Promise<void>;
};

function loadMessengerExtension(extension: string): Promise<ExtensionExports>
{
	return Runtime.loadExtension(extension) as unknown as Promise<ExtensionExports>;
}

function startPhoneCallOfMessenger(phoneNumber: string): Promise<unknown>
{
	return Messenger.startPhoneCall(phoneNumber, {});
}

export function createImPhoneCallStarter(options: ImPhoneCallStarterOptions): ImPhoneCallStarter
{
	const loadExtension = options.loadExtension ?? loadMessengerExtension;
	const startPhoneCall = options.startPhoneCall ?? startPhoneCallOfMessenger;

	// The phone manager is a singleton settled whole in its constructor, out of the application data and the
	// store of the core: the settings are written and the core awaited before it is asked for the first time.
	// The one flag asked is the messenger's own (phoneEnabled && canPerformCallsByUser); the limit of the plan
	// is left to the manager, which offers to lift it instead of refusing.
	async function canCall(): Promise<boolean>
	{
		const [coreExports, phoneExports] = await Promise.all([
			loadExtension(CORE_EXTENSION),
			loadExtension(PHONE_EXTENSION),
			loadExtension(OPENER_EXTENSION),
		]);
		const core = coreExports.Core as MessengerCore;
		const phone = phoneExports.PhoneManager as MessengerPhoneManager;

		core.setApplicationData({ phoneSettings: options.phoneSettings });
		await core.ready();

		return phone.getInstance().canCall();
	}

	async function start(phoneNumber: string | null): Promise<void>
	{
		if (!phoneNumber)
		{
			notifyPhrase(NO_NUMBER_PHRASE_CODE);

			return;
		}

		try
		{
			if (!await canCall())
			{
				notifyPhrase(UNAVAILABLE_PHRASE_CODE);

				return;
			}

			// what became of the call is not reported back by the messenger, so nothing more is said
			await startPhoneCall(phoneNumber);
		}
		catch (error)
		{
			Logger.error(`${LOG_PREFIX}: the call could not be started`, error);
			notifyPhrase(FAILED_PHRASE_CODE);
		}
	}

	return { start };
}
