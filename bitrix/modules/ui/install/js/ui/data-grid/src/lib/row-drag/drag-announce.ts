import { Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

/**
 * How long the arrows rest before the place they have taken a drag to is told, in milliseconds: longer than the
 * repeat of a key held down and than quick presses one after another, shorter than the pause a step is waited for.
 */
export const PLACE_PAUSE = 250;

// The timing of LiveAnnouncer of ui.a11y, which gives no way to ask it: the pause before it fills its region
// (#process), the time it holds a message there (#getDelay) and the longest message it keeps (#normalizeMessage).
const SPEECH_START = 100;
const SPEECH_BASE = 500;
const SPEECH_PER_CHAR = 30;
const SPEECH_MAX = 4000;
const MESSAGE_MAX = 160;

/** How long the announcer takes to tell a message it has just been given, in milliseconds, as it counts it. */
export function getSpeechTime(message: string): number
{
	const length = Math.min(message.trim().length, MESSAGE_MAX);

	return SPEECH_START + Math.min(SPEECH_BASE + SPEECH_PER_CHAR * length, SPEECH_MAX);
}

/**
 * Tells a screen reader of a row or a group dragged by the keyboard: politely, after what it is saying, and through
 * the announcer of the platform, which clears what it has said.
 *
 * The announcer tells all it is given, one after another, and gives no way to take back what waits there. So a place
 * the arrows pass is handed to it only once they rest and the message told before is said, the last place alone, and
 * not a place it has just told: the announcer holds one place of the drag at most, a key held down or pressed at an
 * edge leaves nothing more. The lift, the drop and the cancel are told at once, the place waiting dropped, and nothing
 * is told once the drag is stopped. A phrase missing on the portal tells nothing.
 */
export class DragAnnouncer
{
	#pauseTimer: ReturnType<typeof setTimeout> | null = null;
	#speechTimer: ReturnType<typeof setTimeout> | null = null;
	#place: string | null = null;
	#toldPlace: string | null = null;

	/** A place the arrows have taken the drag to: told once they rest and the announcer is free of the drag. */
	tellPlace(message: string): void
	{
		this.#clearPause();
		this.#place = Type.isStringFilled(message) ? message : null;
		if (this.#place === null)
		{
			return;
		}

		this.#pauseTimer = setTimeout((): void => {
			this.#pauseTimer = null;
			this.#flush();
		}, PLACE_PAUSE);
	}

	/** The lift, the drop or the cancel: told at once, the place still waiting not. */
	tell(message: string): void
	{
		this.#clearPause();
		this.#place = null;
		this.#toldPlace = null;
		this.#announce(message);
	}

	/** The drag is over or its grip gone: the place still waiting is not told. */
	stop(): void
	{
		this.#clearPause();
		if (this.#speechTimer !== null)
		{
			clearTimeout(this.#speechTimer);
			this.#speechTimer = null;
		}

		this.#place = null;
		this.#toldPlace = null;
	}

	#flush(): void
	{
		if (this.#pauseTimer !== null || this.#speechTimer !== null || this.#place === null)
		{
			return;
		}

		const place = this.#place;
		this.#place = null;
		if (place !== this.#toldPlace)
		{
			this.#toldPlace = place;
			this.#announce(place);
		}
	}

	#announce(message: string): void
	{
		if (!Type.isStringFilled(message))
		{
			return;
		}

		LiveAnnouncer.announce(message, 'polite', { preserveDuplicates: true });
		if (this.#speechTimer !== null)
		{
			clearTimeout(this.#speechTimer);
		}

		this.#speechTimer = setTimeout((): void => {
			this.#speechTimer = null;
			this.#flush();
		}, getSpeechTime(message));
	}

	#clearPause(): void
	{
		if (this.#pauseTimer !== null)
		{
			clearTimeout(this.#pauseTimer);
			this.#pauseTimer = null;
		}
	}
}
