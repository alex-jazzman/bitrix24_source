import { ajax } from 'main.core';
import { emitPrivateSharingChanged } from 'disk.sharing-events';

export async function postAccessPrivateRights(objectId, payload)
{
	if (!objectId)
	{
		throw new Error('getAccessRights: fileId is required');
	}

	const response = await ajax.runAction('disk.accessRights.set', {
		data: {
			objectId,
			...payload,
		},
	});
	emitPrivateSharingChanged(Number(objectId));

	return response.data;
}
