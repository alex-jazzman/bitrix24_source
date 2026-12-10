import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

const PORTION_PHRASE_CODE = 'IM_SEARCH_RESULTS_MESSAGES_PORTION_ARIA';

/**
 * Tells a screen reader how many rows the infinite scroll has just added to the message search output.
 *
 * Without it the paging happens in complete silence: the rows are appended below the viewport and no
 * region of the page changes. Only the portions after the first one are announced - the first one draws
 * the whole screen and is read out anyway, and announcing every answer would make the output unreadable.
 * The announcement is polite on purpose: it must not interrupt the row the cursor stands on.
 */
export function announcePortion(count: number): void
{
	// Plural forms live on the Loc of main.core: $Bitrix.Loc has no getMessagePlural at all, and its
	// second argument is a default value rather than a set of replacements.
	const message = Loc.getMessagePlural(PORTION_PHRASE_CODE, count, { '#COUNT#': String(count) });

	LiveAnnouncer.announce(message ?? '', 'polite');
}
