export type CommentInfoMessageFormat = {
	title: string,
	totalCounter: number,
	unreadCounter?: object | null,
	users?: null | Array<{imageUrl: string, defaultIconSvg: string}>,
	showLoader: boolean,
}

// message ids of the plate wording: the comments of a channel and the threads word it differently
export type CommentInfoWording = {
	empty: string,
	emptyWithCounter: string,
	counter: string,
}
