export type MessageStatusGetRequest = {
	bookingId: number,
};

export type MessageStatusDto = {
	title: string,
	description: string,
	semantic: string,
	isDisabled: boolean,
};
