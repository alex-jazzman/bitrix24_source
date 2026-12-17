import { Loc } from 'main.core';

const PhraseByReason = {
	transientUnknown: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_SENDING_FAILED',
	storage: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_STORAGE',
	fileUnavailable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_FILE_UNAVAILABLE',
	chatUnavailable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_CHAT_UNAVAILABLE',
	notWritable: 'IM_NOTIFIER_MESSAGE_FORWARD_REASON_NOT_WRITABLE',
};

export const getReasonText = (reason: ?string): string => {
	return Loc.getMessage(PhraseByReason[reason] ?? PhraseByReason.transientUnknown);
};
