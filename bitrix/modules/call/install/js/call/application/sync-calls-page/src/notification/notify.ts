import { Loc, Text } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Center as NotificationCenter } from 'ui.notification';

// The mark of our own balloon: the messenger notifies through the very same center, and a test reading
// the class of the message alone would read whichever balloon happened to be on the screen.
export const NOTIFICATION_TEST_ID = 'call-sync-calls-notification';

function buildPhrase(phraseCode: string, replacements: Record<string, string>): string
{
	return Loc.getMessage(phraseCode, replacements) || phraseCode;
}

// The phrase comes from the lang file and carries no markup; the values come from the journal, which the
// server hands over as JSON with nothing encoded, so encoding them for the markup is ours to do.
function encodeValues(replacements: Record<string, string>): Record<string, string>
{
	return Object.fromEntries(
		Object.entries(replacements).map(([marker, value]: [string, string]): [string, string] => {
			return [marker, Text.encode(value)];
		}),
	);
}

/**
 * Tells the reader a phrase of the page: the balloon of the product for the eye, the announcer of the page
 * for the screen reader. One wording, two encodings: the balloon is built as markup, so a value reaches it
 * encoded, while the live region is written as text, where an entity would be read out character by
 * character. The balloon is kept silent, or the reader would hear the phrase twice.
 */
export function notifyPhrase(phraseCode: string, replacements: Record<string, string> = {}): void
{
	NotificationCenter.notify({
		content: buildPhrase(phraseCode, encodeValues(replacements)),
		testId: NOTIFICATION_TEST_ID,
		announce: false,
	});

	LiveAnnouncer.announce(buildPhrase(phraseCode, replacements));
}
