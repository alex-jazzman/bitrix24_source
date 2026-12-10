import { Loc } from 'main.core';

import {
	type FormatPolicyLoad,
	getFormatPolicy,
	RestrictionsRequestError,
} from '../../infrastructure/service/restrictions/restrictions';

/**
 * Loads the saved policy for the section.
 *
 * The section shows one line whatever went wrong, so the failure is reduced to a message
 * here: a refusal the server explained speaks for itself, a broken transport has nothing
 * to say and falls back to the local text.
 */
export async function loadFormatPolicy(): Promise<[string | null, FormatPolicyLoad | null]>
{
	try
	{
		return [null, await getFormatPolicy()];
	}
	catch (error)
	{
		return [resolveErrorMessage(error), null];
	}
}

function resolveErrorMessage(error: unknown): string
{
	if (error instanceof RestrictionsRequestError && error.message !== '')
	{
		return error.message;
	}

	return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR') ?? '';
}
