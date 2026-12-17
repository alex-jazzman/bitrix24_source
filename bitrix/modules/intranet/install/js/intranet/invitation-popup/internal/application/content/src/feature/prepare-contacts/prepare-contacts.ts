import { Type } from 'main.core';

import type { DeliveryChannel, InvitationError, InvitationPayload } from '../../const/types';
import { createInvitationPayload, detectChannel } from '../../lib/contact';
import { getInvitationErrorPhrase, normalizeErrorMessage } from '../../lib/message';

export type ContactValue = {
	clientId: string,
	value: string,
};

export type PreparedContact = {
	clientId: string,
	channel: DeliveryChannel,
	payload: InvitationPayload,
};

export type ContactValidationError = {
	clientId: string,
	reason: 'empty' | 'invalid',
};

export type PreparedContacts = {
	contacts: PreparedContact[],
	errors: ContactValidationError[],
};

export type ContactServerError = { clientId: string } & (
	{ phrase: string } | { message: string }
);

const CONTACT_ERROR_PHRASES: Record<string, string> = {
	EMAIL_EXIST_ERROR: 'INTRANET_INVITE_DIALOG_INPUT_EMAIL_EXIST_ERROR',
	PHONE_EXIST_ERROR: 'INTRANET_INVITE_DIALOG_INPUT_PHONE_EXIST_ERROR',
	EMAIL_INVALID_ERROR: 'INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL',
	PHONE_INVALID_ERROR: 'INTRANET_INVITE_DIALOG_VALIDATE_ERROR_PHONE',
};

export function prepareContacts(rows: ContactValue[], isPhoneAvailable: boolean): PreparedContacts
{
	const contacts: PreparedContact[] = [];
	const errors: ContactValidationError[] = [];
	for (const row of rows)
	{
		const value = row.value.trim();
		if (value === '')
		{
			continue;
		}

		const channel = detectChannel(value, isPhoneAvailable);
		if (!channel)
		{
			errors.push({ clientId: row.clientId, reason: 'invalid' });
			continue;
		}

		contacts.push({ clientId: row.clientId, channel, payload: createInvitationPayload(channel, value) });
	}

	if (errors.length === 0 && contacts.length === 0 && rows.length > 0)
	{
		errors.push({ clientId: rows[0].clientId, reason: 'empty' });
	}

	return { contacts: errors.length > 0 ? [] : contacts, errors };
}

export function mapContactErrors(errors: InvitationError[], prepared: PreparedContact[]): ContactServerError[]
{
	const result: ContactServerError[] = [];
	for (const error of errors)
	{
		const phrase = CONTACT_ERROR_PHRASES[error.code ?? ''] ?? getInvitationErrorPhrase(error.code);
		const message = normalizeErrorMessage(error.message);
		const values = error.customData?.emailList ?? error.customData?.phoneList;
		const index = error.customData?.invitationIndex ?? -1;
		for (const [contactIndex, item] of prepared.entries())
		{
			const value = item.payload.EMAIL ?? item.payload.PHONE;
			const matchesValue = Type.isArray(values) && Type.isString(value) && values.includes(value);
			const matchesIndex = Number.isInteger(index) && contactIndex === index;
			if (phrase && (matchesValue || matchesIndex))
			{
				result.push({ clientId: item.clientId, phrase });
			}
			else if (matchesIndex && Type.isStringFilled(message))
			{
				result.push({ clientId: item.clientId, message });
			}
		}
	}

	return result;
}
