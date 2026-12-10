import { Type } from 'main.core';
import 'pull.client';

type ChangedPayload = Readonly<{ eventId?: unknown }>;

export function subscribeSettingsHub(onChanged: (eventId: string | null) => void): () => void
{
	const pullClient = (BX as unknown as { PULL: {
		subscribe: (options: Object) => () => void,
		extendWatch: (tag: string) => void,
	} }).PULL;
	const unsubscribe = pullClient.subscribe({
		moduleId: 'crm',
		command: 'CRM_SETTINGS_HUB_CHANGED',
		callback: (payload: ChangedPayload) => {
			const eventId = payload?.eventId;
			onChanged(Type.isStringFilled(eventId) ? eventId : null);
		},
	});
	try
	{
		pullClient.extendWatch('CRM_SETTINGS_HUB');
	}
	catch (error)
	{
		unsubscribe();

		throw error;
	}

	return (): void => {
		unsubscribe();
	};
}
