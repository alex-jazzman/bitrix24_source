import { ajax } from 'main.core';

export async function getAccessContact({ objectId = null, uniqueCode = null })
{
	if (!objectId && !uniqueCode)
	{
		throw new Error('getAccessContact: objectId or uniqueCode is required');
	}

	const response = uniqueCode
		? await ajax.runAction('disk.accessrights.getUnifiedAccessContact', {
			data: { uniqueCode },
		})
		: await ajax.runAction('disk.api.accessrights.getAccessContact', {
			data: { objectId },
		});

	return response.data?.contact ?? null;
}
