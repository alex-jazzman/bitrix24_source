import { LiveAnnouncer } from 'ui.a11y';

const lastErrors: Map<string, string> = new Map();

/**
 * Speaks the error of the field being edited once: when it appears and when its text changes.
 * Errors shown on opening, after loading and on the other field of a duplicate are only remembered,
 * so the screen reader stays quiet about them.
 */
export function announceFieldError(key: string, text: string, isEdited: boolean): void
{
	if (!text)
	{
		lastErrors.delete(key);

		return;
	}

	if (lastErrors.get(key) === text)
	{
		return;
	}

	lastErrors.set(key, text);
	if (isEdited)
	{
		LiveAnnouncer.announce(text, 'polite');
	}
}
