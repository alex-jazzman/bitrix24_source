/**
 * A row of the thread list. The data is flattened out of the cell of the page (DTO-04) and the
 * models it points at, so the row itself reads nothing from the store and the list can tell an
 * updated row from an untouched one by comparing these fields.
 */
declare type ThreadRowProps = {
	chatId: number,
	dialogId: string,
	replyCount: number,
	unreadCount: number,
	lastMessageDate: string,
	authorId: number,
	authorName: string,
	text: string,
	onClick?: () => void,
};
