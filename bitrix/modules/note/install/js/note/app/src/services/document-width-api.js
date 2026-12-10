import { ajax } from 'main.core';

import { LocalPreferences } from './local-preferences';

export const DocumentWidthApi = {
	async save(fullWidth: boolean): Promise<void>
	{
		try
		{
			await ajax.runAction('main.userOption.saveOptions', {
				json: {
					newValues: [
						{
							c: 'note',
							n: 'document_full_width',
							v: fullWidth ? 'Y' : 'N',
						},
					],
				},
			});
		}
		catch (error)
		{
			// Persistence failure must not break the toggle UX.
			// eslint-disable-next-line no-console
			console.warn('note.app: failed to save document width', error);
		}
	},
};

// Where a visitor's choice goes instead of the portal settings. The public circuit never calls
// main.userOption.saveOptions: the action needs an authorized session, and the settings it writes
// belong to employees.
const PublicDocumentWidthApi = {
	async save(fullWidth: boolean): Promise<void>
	{
		LocalPreferences.saveDocumentFullWidth(fullWidth);
	},
};

// One place decides which store the width goes to; the toggle itself knows nothing about circuits.
export function createDocumentWidthApi(publicMode: boolean = false): Object
{
	return publicMode ? PublicDocumentWidthApi : DocumentWidthApi;
}
