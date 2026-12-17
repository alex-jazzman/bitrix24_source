import { Validation } from 'main.core';
import 'phone_number';

import { type DeliveryChannel, type InvitationPayload } from '../const/types';

export function detectChannel(value: string, isPhoneAvailable: boolean = true): DeliveryChannel | null
{
	if (Validation.isEmail(value))
	{
		return 'email';
	}

	return isPhoneAvailable && BX.PhoneNumber.getValidNumberRegex().test(value) ? 'phone' : null;
}

export function createInvitationPayload(channel: DeliveryChannel, value: string): InvitationPayload
{
	return channel === 'email' ? { EMAIL: value } : { PHONE: value };
}
