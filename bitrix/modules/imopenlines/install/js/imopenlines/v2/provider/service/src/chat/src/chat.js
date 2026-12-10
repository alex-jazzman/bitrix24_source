import { runAction } from 'im.v2.lib.rest';
import { Logger } from 'im.v2.lib.logger';
import { ChatService } from 'im.v2.provider.service.chat';

import { RestMethod } from 'imopenlines.v2.const';

import { LoadServiceOl } from './classes/load';

export class ChatServiceOl extends ChatService
{
	createLoadService(): LoadServiceOl
	{
		return new LoadServiceOl();
	}

	addMembers(chatId: number, userIds: string[], departmentIds: number[]): Promise
	{
		return runAction(RestMethod.linesV2ChatAddMembers, {
			data: { chatId, userIds, departmentIds },
		}).catch((error) => {
			Logger.error('ChatServiceOl.addMembers: request error', error);

			throw error;
		});
	}
}
