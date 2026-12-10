import { type RestClient } from 'rest.client';

import { runAction } from 'im.v2.lib.rest';
import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';

type FileId = number | string;

type DownloadUrlResponse = {
	downloadUrl: string,
};

export class DiskService
{
	#restClient: RestClient;

	constructor()
	{
		this.#restClient = Core.getRestClient();
	}

	delete({ chatId, fileId }): Promise
	{
		const queryParams = { chat_id: chatId, file_id: fileId };

		return this.#restClient.callMethod(RestMethod.imDiskFileDelete, queryParams)
			.catch((result: RestResult) => {
				console.error('DiskService: error deleting file', result.error());
			});
	}

	async save(fileIds: FileId[]): Promise
	{
		const normalizedIds = fileIds.map((id) => Number.parseInt(id, 10));

		return runAction(RestMethod.imV2DiskFileSave, {
			data: { ids: normalizedIds },
		}).catch(([error]) => {
			console.error('DiskService: error saving file on disk', error);
			throw error;
		});
	}

	// The stored urlDownload is a page load snapshot, so the address is asked again: the answer is either
	// a working link or a policy refusal.
	async getDownloadUrl(fileId: number): Promise<string>
	{
		const response: DownloadUrlResponse = await runAction(RestMethod.imV2FileDownload, {
			data: { fileId },
		}).catch(([error]) => {
			console.error('DiskService: error getting file download url', error);
			throw error;
		});

		return response.downloadUrl;
	}
}
