import { ajax, Type } from 'main.core';

export type PendingInvitationMetadata = {
	status: 'pending';
	mailboxId: string;
	email: string;
	expiresAt: string | null;
	manualDelivery: boolean;
};

export type InvitationMetadata = PendingInvitationMetadata | {
	status: 'received';
	mailboxId: string;
};

export async function loadMetadata(mailboxId: string): Promise<InvitationMetadata | null>
{
	try
	{
		const response = await ajax.runAction('mailservice.Invitation.metadata', {
			method: 'GET',
			getParameters: { mailboxId },
		});
		const data = response.data;
		if (!Type.isPlainObject(data) || data.mailboxId !== mailboxId)
		{
			return null;
		}

		if (data.status === 'received')
		{
			return { status: 'received', mailboxId };
		}

		if (
			(data.status !== undefined && data.status !== 'pending')
			|| !Type.isStringFilled(data.email)
			|| (!Type.isNull(data.expiresAt) && !Type.isStringFilled(data.expiresAt))
			|| !Type.isBoolean(data.manualDelivery)
		)
		{
			return null;
		}

		return {
			status: 'pending',
			mailboxId: data.mailboxId,
			email: data.email,
			expiresAt: data.expiresAt,
			manualDelivery: data.manualDelivery,
		};
	}
	catch
	{
		return null;
	}
}
