export type ConnectorUpdateParams = {
	chatId: number,
	dialogId: string,
	connector: {
		lineId: number,
	},
	// settings of the new line; absent while the portal runs an older backend
	lineSettings: ?{
		lineId: number,
		confirmClose: boolean,
	},
};
