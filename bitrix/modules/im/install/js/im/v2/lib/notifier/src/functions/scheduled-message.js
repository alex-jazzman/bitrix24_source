import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { ErrorCode, ScheduledMessageField } from 'im.v2.const';

import { showNotification } from '../utils/notification';

const ErrorPhraseByCode = {
	[ErrorCode.scheduledMessage.sendAtOutOfRange]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR',
	[ErrorCode.scheduledMessage.invalidSendAt]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR',
	[ErrorCode.scheduledMessage.chatNotFound]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_CHAT_NOT_FOUND_ERROR',
	[ErrorCode.scheduledMessage.accessDenied]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_ACCESS_DENIED_ERROR',
	[ErrorCode.scheduledMessage.perChatLimitExceeded]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_CHAT_LIMIT_ERROR',
	[ErrorCode.scheduledMessage.notFound]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_NOT_FOUND_ERROR',
	[ErrorCode.scheduledMessage.sendingFailed]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SENDING_FAILED_ERROR',
};

const ErrorPhraseByValidationField = {
	[ScheduledMessageField.message]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_TEXT_ERROR',
	[ScheduledMessageField.sendAt]: 'IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE_ERROR',
};

export const ScheduledMessageNotifier = {
	onCreateComplete(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_CREATE_COMPLETE');

		showNotification(text);
		LiveAnnouncer.announce(text, 'polite');
	},

	onSendNowComplete(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_SEND_NOW_COMPLETE');

		showNotification(text);
		LiveAnnouncer.announce(text, 'polite');
	},

	onRescheduleComplete(sendAtText: string): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_RESCHEDULE_COMPLETE', {
			'#DATE#': sendAtText,
		});

		showNotification(text);
		LiveAnnouncer.announce(text, 'polite');
	},

	onDeleteComplete(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_SCHEDULED_MESSAGE_DELETE_COMPLETE');

		showNotification(text);
		LiveAnnouncer.announce(text, 'polite');
	},

	onError(code: string): void
	{
		const phraseCode = ErrorPhraseByCode[code] ?? ErrorPhraseByValidationField[code];
		const text = Loc.getMessage(phraseCode ?? 'IM_NOTIFIER_DEFAULT_ERROR');

		showNotification(text);
		LiveAnnouncer.announce(text, 'assertive');
	},
};
