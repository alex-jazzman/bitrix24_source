/**
 * The place the employee opened the form from; the module checks it when it gives out the ticket.
 */
export type EntryContext = Record<string, number | string>;

/**
 * The ticket is given out for this very opening of the layer: the form sends it along, and the item it
 * creates gets the context of the entry point by it.
 */
export type FormEmbedDto = {
	html: string,
	ticket: string,
	formId: number,
};

export type FormEmbedFailure = {
	message: string,
	url: string | null,
};
