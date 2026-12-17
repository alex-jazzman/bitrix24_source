declare type StickerUploadTaskOptions = {
	taskId: string,
	type: string,
	mimeType: string,
	name: string,
	url: string,
	params: {
		stickerId: string,
		kind: 'file' | 'preview',
	},
};
