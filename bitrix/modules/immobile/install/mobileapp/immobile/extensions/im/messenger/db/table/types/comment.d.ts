// a row of b_im_comment as it goes to the base: the values are already serialized by the table
declare type CommentStoredData = {
	commentChatId: number,
	parentMessageId: number,
	parentChatId: number,
	// absent while no value has ever been written to the row
	messageCount?: number | '',
	// null while the number of the replies is unknown; a zero is a real answer of the server
	replyCount: number | null,
	lastUserIds?: string,
	isUserSubscribed: '0' | '1',
};
