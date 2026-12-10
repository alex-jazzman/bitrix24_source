import { Loc, Text } from 'main.core';
import { UI } from 'ui.notification';

const NOTIFICATION_DELAY = 4000;

export async function flushNodeSettingsBeforeLaunch(session: ?{ flush: () => Promise<boolean> }): Promise<boolean>
{
	if (session === null)
	{
		return true;
	}

	const isFlushed = await session.flush();
	if (!isFlushed)
	{
		UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_SETTINGS_NOT_SAVED') ?? ''),
			autoHideDelay: NOTIFICATION_DELAY,
		});
	}

	return isFlushed;
}
