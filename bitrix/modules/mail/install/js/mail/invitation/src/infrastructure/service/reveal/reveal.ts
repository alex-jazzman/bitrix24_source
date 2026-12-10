import { ajax, Type } from 'main.core';

export async function revealInvitation(mailboxId: string): Promise<string | null>
{
	try
	{
		const response = await ajax.runAction('mailservice.Invitation.reveal', {
			method: 'POST',
			data: { mailboxId },
		});
		if (!Type.isPlainObject(response.data) || !Type.isStringFilled(response.data.url))
		{
			return null;
		}

		const url = new URL(response.data.url);

		return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
	}
	catch
	{
		return null;
	}
}
