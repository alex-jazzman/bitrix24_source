import { Type } from 'main.core';
import { LiveAnnouncer, type AriaLivePoliteness } from 'ui.a11y';

/**
 * How long `LiveAnnouncer` holds a message before it takes the next one. The numbers repeat its
 * defaults (ui/install/js/ui/a11y/src/live-announcer/live-announcer.ts:34-36): it exposes neither
 * the numbers nor the state of its queue, so the editor keeps an estimate of its own.
 */
export const LIVE_ANNOUNCER_TIMING: {
	baseDelay: number,
	charDelay: number,
	maxDelay: number,
} = Object.freeze({
	baseDelay: 500,
	charDelay: 30,
	maxDelay: 4000,
});

// `LiveAnnouncer` writes a message into its region a frame after it takes it.
export const ANNOUNCE_FRAME_MARGIN: number = 20;

/**
 * The estimate reads the clock through `Date.now()`: it is the clock the editor already measures
 * time with, and the one the fake timers of the tests replace.
 */
let busyUntil: number = -Infinity;
let lastClockReading: number = -Infinity;
type SequenceOptions = {
	owner: string,
	generation: number,
	onDelivered?: ({ generation: number, index: number, message: string }) => void,
	onReplaced?: ({ generation: number, byOwner?: string, byGeneration?: number }) => void,
	onCancelled?: ({ generation: number, byOwner?: string }) => void,
};
type PendingMessage = { index: number, message: string };
let pendingMessages: Array<PendingMessage> = [];
let currentSequence: ?SequenceOptions = null;
let sequenceTimer: ?number = null;

/**
 * `Date.now()` may be set back: the system time is corrected, or fake timers are restored. The estimate
 * then keeps the time left, not the moment it ended at by the clock that is gone.
 */
function readClock(): number
{
	const now = Date.now();
	if (now < lastClockReading)
	{
		busyUntil -= lastClockReading - now;
	}
	lastClockReading = now;

	return now;
}

export function estimateAnnouncementDuration(message: string): number
{
	const { baseDelay, charDelay, maxDelay } = LIVE_ANNOUNCER_TIMING;

	return Math.min(baseDelay + charDelay * message.length, maxDelay);
}

// Native active-descendant speech does not pass through LiveAnnouncer's queue.
export function reserveNativeAnnouncement(message: string): void
{
	if (Type.isString(message) && message.trim() !== '')
	{
		busyUntil = Math.max(busyUntil, readClock() + estimateAnnouncementDuration(message.trim()));
	}
}

function speak(message: string, politeness: AriaLivePoliteness): void
{
	if (!Type.isString(message) || message.trim() === '')
	{
		return;
	}

	const now = readClock();
	busyUntil = Math.max(now, busyUntil) + estimateAnnouncementDuration(message.trim());
	LiveAnnouncer.announce(message, politeness);
}

/**
 * Everything the editor says goes through here, and it says it politely: the live region belongs to
 * `ui.a11y`, and the editor keeps none of its own.
 */
export function announce(message: string): void
{
	speak(message, 'polite');
}

// Interrupting the reader is the price of an error, and only of an error.
export function announceError(message: string): void
{
	speak(message, 'assertive');
}

function getDelayUntilFree(): number
{
	const now = readClock();

	return Math.max(0, busyUntil + ANNOUNCE_FRAME_MARGIN - now);
}

function clearSequenceTimer(): void
{
	if (sequenceTimer !== null)
	{
		clearTimeout(sequenceTimer);
		sequenceTimer = null;
	}
}

function giveNextMessage(): void
{
	sequenceTimer = null;

	if (pendingMessages.length === 0)
	{
		return;
	}

	// Anything said through `announce()` or `announceError()` meanwhile has pushed the estimate further.
	const delay = getDelayUntilFree();
	if (delay > 0)
	{
		sequenceTimer = setTimeout(giveNextMessage, delay);

		return;
	}

	const item = pendingMessages.shift();
	const sequence = currentSequence;
	announce(item.message);
	sequence?.onDelivered?.({ generation: sequence.generation, index: item.index, message: item.message });

	if (currentSequence === sequence && pendingMessages.length > 0)
	{
		sequenceTimer = setTimeout(giveNextMessage, getDelayUntilFree());
	}
}

/**
 * The one queue of the editor on top of `announce()`. A message handed to `LiveAnnouncer` can no
 * longer be taken back, so the queue hands over one message at a time, and only when the previous
 * one has been spoken by the estimate: what is not handed over yet can still be dropped. A new
 * sequence replaces the previous one together with its tail.
 *
 * Messages that reach `LiveAnnouncer` past `announce.js` are not seen by the estimate: a polite one
 * sounds between the messages of the sequence, and at most one message leaks past a drop.
 */
export function announceSequence(messages: Array<string>, options?: SequenceOptions): void
{
	if (currentSequence !== null)
	{
		currentSequence.onReplaced?.({
			generation: currentSequence.generation,
			byOwner: options?.owner,
			byGeneration: options?.generation,
		});
	}
	clearSequenceTimer();
	currentSequence = options ?? null;

	pendingMessages = messages
		.map((message, index) => ({ index, message }))
		.filter(({ message }) => Type.isString(message) && message.trim() !== '');
	giveNextMessage();
}

// Drops the messages not handed over yet; the one already handed over is left to finish.
export function cancelAnnounceSequence(options?: { owner: string, generation: number, byOwner?: string }): void
{
	if (options && (currentSequence?.owner !== options.owner
		|| currentSequence.generation !== options.generation))
	{
		return;
	}

	currentSequence?.onCancelled?.({
		generation: currentSequence.generation,
		byOwner: options?.byOwner,
	});
	clearSequenceTimer();
	pendingMessages = [];
	currentSequence = null;
}
