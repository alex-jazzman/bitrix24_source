// What the owner of a kind of chat registers for the bar.
// - id becomes the class of the button and the key of the row, so it must match neither an action of
//   the bar nor one of another owner; `vote` and `more` carry styles of their own besides.
// - labelCode is read through the localization of the page, so the phrase comes with the owner's extension.
// - clickHandler gets the button the press came from and the dialogId of the chat the bar stands in.
// - showCondition is a value fixed with the record; what differs from chat to chat goes into the
//   function the owner registers with.
export type CustomQuickAction = {
	id: string,
	icon?: string,
	labelCode: string,
	clickHandler: Function,
	showCondition?: boolean,
	testId: string,
};

// what the bar adds to the records of an owner for its own needs: the flag of a menu, which the
// show more button carries, and the place in the composition the glow takes its colour by
export type QuickAction = CustomQuickAction & {
	withMenu?: boolean,
	glowIndex?: number,
};
