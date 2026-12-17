import { Type } from 'main.core';

import { type LinkCapability, type NormalizedDeliveryResult } from '../const/types';

export function normalizeLinkCapability(data: unknown): LinkCapability
{
	if (!Type.isPlainObject(data))
	{
		throw new TypeError('Invalid invitation link response.');
	}

	const source = data as Record<string, unknown>;
	const link = Type.isStringFilled(source.invitationLink) ? source.invitationLink : source.link;

	return {
		available: source.available === true,
		unavailabilityReason: Type.isStringFilled(source.unavailabilityReason) ? source.unavailabilityReason : null,
		registerEnabled: source.registerEnabled === true,
		link: Type.isStringFilled(link) ? link : null,
	};
}

export function normalizeDeliveryResult(data: unknown): NormalizedDeliveryResult
{
	if (
		!Type.isPlainObject(data)
	)
	{
		throw new TypeError('Invalid invitation response.');
	}

	const source = data as Record<string, unknown>;
	if (
		!Type.isArray(source.invitedUserIds)
		|| !source.invitedUserIds.every((id) => Type.isNumber(id) && Number.isInteger(id) && id > 0)
		|| (source.isRestoreUsersAccessAvailable !== undefined && !Type.isBoolean(source.isRestoreUsersAccessAvailable))
		|| (source.firedUserList !== undefined && (
			!Type.isArray(source.firedUserList)
			|| !source.firedUserList.every((user) => {
				return Type.isPlainObject(user)
					&& Type.isString(user.login)
					&& (source.isRestoreUsersAccessAvailable !== true
						|| (Type.isNumber(user.id) && Number.isInteger(user.id) && user.id > 0 && Type.isString(user.name)))
				;
			})
		))
	)
	{
		throw new TypeError('Invalid invitation response.');
	}

	return {
		status: source.invitedUserIds.length > 0 ? 'success' : 'nochange',
		invitedUserIds: source.invitedUserIds,
		firedUserList: source.firedUserList ?? [],
		isRestoreUsersAccessAvailable: source.isRestoreUsersAccessAvailable === true,
	} as NormalizedDeliveryResult;
}
