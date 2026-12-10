import { LiveAnnouncer } from 'ui.a11y';

import { type ScreenReaderAnnouncer } from 'call.component.view.sync-calls-page';

// The port of the voice satisfied by the announcer of the portal. The phrase is handed over as it is:
// the live region is written as text, so an entity there would be read out character by character.
// The announcer is never destroyed: it is one for the whole page and belongs to the portal.

// How politely the list speaks, fixed here and nowhere else: a page that finished loading is news the
// reader may be told once the sentence they are on is over.
const POLITENESS = 'polite';

export function createLiveScreenReaderAnnouncer(): ScreenReaderAnnouncer
{
	return {
		announce: (message: string): void => {
			LiveAnnouncer.announce(message, POLITENESS);
		},
	};
}
