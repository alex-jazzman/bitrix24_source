import { Loc } from 'main.core';

import { type RestrictionsRejection } from '../../infrastructure/service/restrictions/mappers';
import {
	RestrictionsRequestError,
	saveFormatPolicy as sendFormatPolicy,
} from '../../infrastructure/service/restrictions/restrictions';
import { type FormatPolicyDraft, type FormatPolicySnapshot } from '../../model/format-policy/types';

/**
 * A refusal as the section shows it: one line about what went wrong and the items the server named
 * back, so the administrator finds them instead of reading through the list.
 *
 * Extensions and presets are kept apart, because they are found in different places: an extension
 * lies on the screen as a chip and is named as it was typed, while a preset lives in the dropdown
 * and is known there by its title - the id the server names it by is nowhere on the screen.
 */
export type FormatPolicySaveFailure = {
	message: string,
	rejectedExtensions: string[],
	rejectedPresets: string[],
};

/**
 * Saves the edited policy.
 *
 * The answer is the stored snapshot, not the list that was sent: the server normalizes what it
 * takes, and only that snapshot may become the new ground of the section.
 */
export async function saveFormatPolicy(
	draft: FormatPolicyDraft,
): Promise<[FormatPolicySaveFailure | null, FormatPolicySnapshot | null]>
{
	try
	{
		return [null, await sendFormatPolicy(draft)];
	}
	catch (error)
	{
		return [resolveFailure(error), null];
	}
}

function resolveFailure(error: unknown): FormatPolicySaveFailure
{
	if (!(error instanceof RestrictionsRequestError))
	{
		return { message: localMessage(), rejectedExtensions: [], rejectedPresets: [] };
	}

	const rejection: RestrictionsRejection = error.rejection;

	return {
		message: error.message === '' ? localMessage() : error.message,
		rejectedExtensions: [...rejection.extensions],
		rejectedPresets: [...rejection.presets],
	};
}

function localMessage(): string
{
	return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_ERROR') ?? '';
}
