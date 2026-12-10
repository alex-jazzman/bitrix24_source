import { isValid } from 'im.v2.lib.scheduled-message';

const lastSendAtByChat: Map<string, number> = new Map();

export const rememberSendAt = (dialogId: string, sendAt: number): void => {
	lastSendAtByChat.set(dialogId, sendAt);
};

export const recallSendAt = (dialogId: string): number | null => {
	const remembered = lastSendAtByChat.get(dialogId);

	return remembered && isValid(remembered) ? remembered : null;
};
