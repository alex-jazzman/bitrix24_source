import { ajax } from 'main.core';

import { LocalPreferences } from './local-preferences';

export const ThemeApi = {
	async save(theme: string): Promise<void>
	{
		const normalized = theme === 'dark' ? 'dark' : 'light';
		try
		{
			await ajax.runAction('main.userOption.saveOptions', {
				json: {
					newValues: [
						{
							c: 'note',
							n: 'theme',
							v: normalized,
						},
					],
				},
			});
		}
		catch (error)
		{
			// Persistence failure must not break the toggle UX.
			// eslint-disable-next-line no-console
			console.warn('note.app: failed to save theme', error);
		}
	},
};

// Where a visitor's choice goes instead of the portal settings. The public circuit never calls
// main.userOption.saveOptions: the action needs an authorized session, and the settings it writes
// belong to employees.
const PublicThemeApi = {
	async save(theme: string): Promise<void>
	{
		LocalPreferences.saveTheme(theme);
	},
};

// One place decides which store the theme goes to; the toggle itself knows nothing about circuits.
export function createThemeApi(publicMode: boolean = false): Object
{
	return publicMode ? PublicThemeApi : ThemeApi;
}
