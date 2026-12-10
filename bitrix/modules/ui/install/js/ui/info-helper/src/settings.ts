import { Extension } from 'main.core';
import { type InfoHelperSettings } from './types/configurations';

export function getInfoHelperSettings(): InfoHelperSettings
{
	// SettingsCollection copies the extension settings into its own properties.
	return Extension.getSettings('ui.info-helper') as unknown as InfoHelperSettings;
}
