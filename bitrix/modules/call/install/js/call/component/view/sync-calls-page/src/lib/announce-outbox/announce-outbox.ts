/**
 * How long the shared voice of the portal keeps one phrase of the list, in milliseconds. Read off the
 * announcer of ui.a11y: it holds a phrase for min(500 + 30 x length, 4000) ms. The list says
 * CALL_SYNC_CALLS_LIST_LOADING, CALL_SYNC_CALLS_LIST_LOADED, the title of the empty state it draws --
 * CALL_SYNC_CALLS_EMPTY_STATE_TITLE or CALL_SYNC_CALLS_NOTHING_FOUND_TITLE --,
 * CALL_SYNC_CALLS_LIST_RELOAD_ERROR, and CALL_SYNC_CALLS_LIST_NEXT_PAGE_LOADED and
 * CALL_SYNC_CALLS_LIST_RELOADED with the count of a page, which PAGE_SIZE of the store keeps to two
 * digits. The longest of them in Russian is the refusal of a reload, 34 characters held for 1520 ms.
 * The beat holds any phrase up to 36 characters (1580 ms); a translation longer than that breaks the
 * budget, and the voice queue starts to grow by a phrase on every beat again. The budget is held for
 * every language by SyncCallsPageAnnouncerPhraseLengthTest of the module: a new beat moves its limit too.
 *
 * The number is a measurement of somebody else's module and never a setting of it: nothing here
 * reaches into the announcer.
 */
export const SHARED_VOICE_BEAT_MS = 1600;

/**
 * How many phrases the voice may owe before the next one is held back: a whole pair still in the
 * air -- the start of a load and its end -- plus the word that answers what the reader did just now.
 */
const PHRASES_IN_FLIGHT = 3;

/**
 * How many phrases wait at most. A third one written while a pair is waiting means the list has
 * moved on twice since, and the oldest is the one worth losing.
 */
const PHRASES_HELD = 2;

export type AnnounceOutboxOptions = {
	speak: (phrase: string) => void;
	beatMs?: number;
};

export type AnnounceOutbox = {
	write: (phrase: string) => void;
	dropHeldPhrases: () => void;
	destroy: () => void;
};

/**
 * The outbox of everything the list says.
 *
 * The voice of the portal is shared with the rest of the page: its queue has no ceiling and throws
 * nothing away. A list handing it every state of its work fills that queue faster than it drains,
 * and the reader hears the answer to what they do now behind the history of what they did before.
 * So phrases are handed over no faster than the voice speaks them, and what cannot leave yet waits
 * here, where it can still be dropped once the list it speaks of is gone.
 *
 * The beat is a model of the voice and not a reading of it: being wrong about it costs at most one
 * phrase said a beat late.
 */
export function createAnnounceOutbox(options: AnnounceOutboxOptions): AnnounceOutbox
{
	const beatMs = options.beatMs ?? SHARED_VOICE_BEAT_MS;

	const held: string[] = [];
	// how many phrases the voice still owes by the model above
	let owed = 0;
	let beat: ReturnType<typeof setTimeout> | null = null;

	function handOver(phrase: string): void
	{
		owed += 1;
		options.speak(phrase);

		if (beat === null)
		{
			beat = setTimeout(onBeat, beatMs);
		}
	}

	function onBeat(): void
	{
		beat = null;
		owed -= 1;

		while (held.length > 0 && owed < PHRASES_IN_FLIGHT)
		{
			handOver(held.shift() as string);
		}

		// The beat runs only while the voice owes something, so an idle list leaves no timer behind.
		if (owed > 0 && beat === null)
		{
			beat = setTimeout(onBeat, beatMs);
		}
	}

	return {
		// A phrase written while something already waits queues behind it: otherwise the end of a pair
		// would be said before its start.
		write(phrase: string): void
		{
			if (held.length === 0 && owed < PHRASES_IN_FLIGHT)
			{
				handOver(phrase);

				return;
			}

			held.push(phrase);

			while (held.length > PHRASES_HELD)
			{
				held.shift();
			}
		},
		// What has already been handed over is not taken back: the queue of the portal is not ours.
		dropHeldPhrases(): void
		{
			held.length = 0;
		},
		destroy(): void
		{
			held.length = 0;
			owed = 0;

			if (beat !== null)
			{
				clearTimeout(beat);
				beat = null;
			}
		},
	};
}
