import { Loc, Text, Type, util } from 'main.core';

export const COMMON_ERROR_PHRASE = 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON';

export function getInvitationErrorPhrase(code?: string | number): string | undefined
{
	return code === 'delivery_unavailable' ? COMMON_ERROR_PHRASE : undefined;
}

export function message(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

export function normalizeErrorMessage(value: unknown): string
{
	return Type.isStringFilled(value)
		? Text.decode(util.strip_tags(value.replaceAll(/<br\s*\/?>/gi, '\n'))).trim()
		: ''
	;
}
