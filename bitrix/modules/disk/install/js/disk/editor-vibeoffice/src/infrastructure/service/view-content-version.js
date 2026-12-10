import { ajax, Type } from 'main.core';

export type ViewContentVersion = {
	globalContentVersion: number,
	isNewerThanSnapshot: boolean,
};

export async function readViewContentVersion(
	documentSession: { id: number, hash: string },
): Promise<ViewContentVersion>
{
	const response = await ajax.runComponentAction('bitrix:disk.file.editor-vibeoffice', 'getViewContentVersion', {
		mode: 'ajax',
		json: {
			documentSessionId: documentSession.id,
			documentSessionHash: documentSession.hash,
		},
	});
	const data = response?.data;
	if (
		response?.status !== 'success'
		|| !Number.isSafeInteger(data?.globalContentVersion)
		|| data.globalContentVersion < 0
		|| !Type.isBoolean(data.isNewerThanSnapshot)
	)
	{
		throw new TypeError('Invalid VIEW content version response');
	}

	return {
		globalContentVersion: data.globalContentVersion,
		isNewerThanSnapshot: data.isNewerThanSnapshot,
	};
}
