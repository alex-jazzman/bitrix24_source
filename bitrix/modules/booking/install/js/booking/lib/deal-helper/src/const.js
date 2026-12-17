/**
 * How an attempt to create a deal by hand ended. The button of the card block and the crm badge
 * both show their own message, so the flow names the outcome instead of drawing it.
 */
export const DealCreationOutcome = Object.freeze({
	// A deal was created, or the crm form was opened for an item that has no resource of its own.
	Done: 'done',
	// The menu of categories is open: the manager is choosing, the outcome will come after the click.
	Choosing: 'choosing',
	// The chosen category was gone by the time the deal was asked for (ERR-006).
	CategoryGone: 'category_gone',
	// The server refused for any other reason.
	Failed: 'failed',
});
