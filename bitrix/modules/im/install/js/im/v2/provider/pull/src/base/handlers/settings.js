import { Core } from 'im.v2.application.core';
import { Logger } from 'im.v2.lib.logger';
import { UuidManager } from 'im.v2.lib.uuid';
import { SettingsService } from 'im.v2.provider.service.settings';

import { type PullExtraParams } from '../../types/common';
import { type SettingsUpdateParams } from '../../types/settings';

export class SettingsPullHandler
{
	handleSettingsUpdate(params: SettingsUpdateParams, extra: PullExtraParams)
	{
		Logger.warn('SettingsPullHandler: handleSettingsUpdate', params);

		// The server sends a change back to its author as well, and the echo of a write of this very
		// client carries the uuid it marked the write with.
		const uuidManager = UuidManager.getInstance();
		if (uuidManager.hasActionUuid(extra.action_uuid))
		{
			Logger.warn('SettingsPullHandler: handleSettingsUpdate: we have this uuid, skip');
			uuidManager.removeActionUuid(extra.action_uuid);

			return;
		}

		// A change of another client is not an echo, but the value the user is turning right now is
		// not on the server yet, so until it is written the local one stays.
		const settingsToUpdate: SettingsUpdateParams = {};
		Object.entries(params).forEach(([settingName, value]) => {
			if (!SettingsService.hasUnconfirmedChange(settingName))
			{
				settingsToUpdate[settingName] = value;
			}
		});

		if (Object.keys(settingsToUpdate).length === 0)
		{
			return;
		}

		void Core.getStore().dispatch('application/settings/set', settingsToUpdate);
	}
}
