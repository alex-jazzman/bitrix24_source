import { Loc } from 'main.core';
import { NoteRequestError } from 'note.client';

import { ExternalAccessErrorCode } from '../../const';

/** Where a refusal of the server belongs in the tab and what it says there. */
export type Refusal = {
	saveError: string | null,
	expiresError: string | null,
	closeRequested: boolean,
};

function getMessage(code: string): string
{
	return Loc.getMessage(code) || '';
}

/** Both requests of the tab — the switch and the save — are refused in the same three ways. */
export function refusalOf(error: Error): Refusal
{
	const codes: string[] = error instanceof NoteRequestError ? error.codes : [];

	// The right to manage the link is gone, and nothing on this tab can be done any more.
	if (codes.includes(ExternalAccessErrorCode.Forbidden))
	{
		return {
			saveError: getMessage('NOTE_SHARE_POPUP_ERROR_FORBIDDEN'),
			expiresError: null,
			closeRequested: true,
		};
	}

	// A term already gone is the one refusal that belongs under a field of the card.
	if (codes.includes(ExternalAccessErrorCode.InvalidExpires))
	{
		return {
			saveError: null,
			expiresError: getMessage('NOTE_SHARE_POPUP_EXPIRES_PAST'),
			closeRequested: false,
		};
	}

	return {
		saveError: getMessage('NOTE_SHARE_POPUP_ERROR_GENERAL'),
		expiresError: null,
		closeRequested: false,
	};
}
