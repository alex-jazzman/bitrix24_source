/** A button of the native bottom panel of the openline chat, before its phrase is resolved. */
declare type OpenlineBottomPanelButton = {
	id: 'answer' | 'skip' | 'transfer' | 'finish',
	locKey: string,
	testId: string,
	design: 'filled' | 'filled-alert' | 'outline',
}

/** The native bottom panel of the openline chat: the description phrase and the buttons in their order. */
declare type OpenlineBottomPanel = {
	descriptionLocKey: string,
	buttons: Array<OpenlineBottomPanelButton>,
}
