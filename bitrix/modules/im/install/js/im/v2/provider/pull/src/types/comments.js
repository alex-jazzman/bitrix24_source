import { type ChatTypeItem } from 'im.v2.const';

export type CommentSubscribeParams = {
	messageId: number,
	subscribe: boolean
};

// `chatTypes` is absent when the clearing was not limited to a nameable set - an old server never
// sends it at all. Its values are the same ones a chat carries in its own `type`.
export type ReadChildrenParams = {
	chatId: number,
	chatTypes?: ChatTypeItem[],
};
