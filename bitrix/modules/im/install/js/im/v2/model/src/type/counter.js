import type { ChatTypeItem, RecentType } from 'im.v2.const';

export type CounterItem = {
	chatId: number,
	parentChatId: number,
	counter: number,
	isMarkedAsUnread: boolean,
	isMuted: boolean,
	isNonAnswered: boolean,
	recentSections: RecentSectionItem[],
	// null until the server names it: an old portal omits the field, and a pull handler builds the item
	// without it
	type: ?ChatTypeItem,
};

type RecentSectionItem = $Values<RecentType>;
