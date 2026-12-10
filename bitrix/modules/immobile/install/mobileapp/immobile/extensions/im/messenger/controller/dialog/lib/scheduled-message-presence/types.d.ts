declare type ScheduledMessagePresenceManagerParams = {
	/** 0 while the chat is not known yet */
	getChatId: () => number,
	/** whether the button of the input row belongs in the chat */
	isAvailable: () => boolean,
	/** called when the value shown by the button changes */
	onChange: () => void,
	/** wall clock of the freshness check, `Date.now` by default */
	now?: () => number,
};
