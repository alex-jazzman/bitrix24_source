import { Type } from 'main.core';
import 'ui.notification';

import { runAction, type RunActionError } from 'im.v2.lib.rest';
import { Notifier } from 'im.v2.lib.notifier';
import { Logger } from 'im.v2.lib.logger';

import { RestMethod } from 'imopenlines.v2.const';

export type StartSessionResult = {
	result: boolean,
};

// the server already explains these errors with a system message in the chat
const ErrorCodeShownInChat = new Set(['VERSION_LOWER_THEN_REQUIRED', 'MULTIDIALOG_CREATE_ERROR']);

const isShownInChat = (errors: RunActionError[]): boolean => {
	if (!Type.isArray(errors))
	{
		return false;
	}

	return errors.some((error) => ErrorCodeShownInChat.has(error.code));
};

const showError = (errors: RunActionError[]): void => {
	const errorWithText = Type.isArray(errors)
		? errors.find((error) => Type.isStringFilled(error.message))
		: null;

	if (errorWithText)
	{
		BX.UI.Notification.Center.notify({ content: errorWithText.message });

		return;
	}

	Notifier.onDefaultError();
};

export class MessageService
{
	addSession(dialogId: string, messageId: string | number): Promise
	{
		const queryParams = {
			data: { dialogId, messageId },
		};

		return runAction(RestMethod.linesV2MessageAddSession, queryParams)
			.catch((errors) => {
				Logger.error('Imol.StartMultidialog: request error', errors);
				if (!isShownInChat(errors))
				{
					showError(errors);
				}
			});
	}

	startSession(dialogId: string, messageId: string | number, errorMessageId: number = 0): Promise<?StartSessionResult>
	{
		const queryParams = {
			data: { dialogId, messageId, errorMessageId },
		};

		return runAction(RestMethod.linesV2MessageStartSession, queryParams)
			.catch((errors) => {
				Logger.error('Imol.StartSessionByMessage: request error', errors);
				showError(errors);

				return null;
			});
	}
}
