/**
 * The window in which a recorder status can still be the autostart of the recording.
 *
 * The portal decides about the autostart once, when it builds the call, so only the first status
 * that settles the question can be that decision speaking. Every later transition into ENABLED
 * belongs to somebody: a participant pressed the switch, or the recorder came back after a
 * reconnect.
 *
 * Without this the predicate of the autostart would be asked instead, and it answers a different
 * question - "does the recording start by itself on this portal?" rather than "is THIS transition
 * the autostart?". The two part ways exactly when the autostart failed: no event left, no mark was
 * put anywhere, and a later manual switch by another participant made the initiator report an
 * automatic start for somebody else's click.
 *
 * The answer is held per call, and an answer once given is never dropped: a status of another call
 * settles nothing about this one, and neither does leaving a call - coming back into it must not
 * report somebody else's switch as an automatic start. The window of a call is open for one reason
 * only: nothing has answered about that call yet.
 */
export class CopilotAutostartWindow
{
	#answeredCalls = new Set();

	/**
	 * Answers whether the autostart may still be what turned the recorder on, and closes the window
	 * once a status settles that question.
	 *
	 * A settling status is the one that answers it: the recorder turned on, or the attempt failed.
	 * Anything before that leaves the window open, and it has to - measured on a live group call, the
	 * autostart arrives as the SECOND status: the answer to joining the room carries UNAVAILABLE
	 * first, and the recorder turns on about a second later. A window that closed on any first status
	 * would silence the report of every real autostart.
	 *
	 * A call that cannot be named gets no window: there would be nothing to key the answer by, and
	 * reporting an autostart for an unnamed call is worse than staying silent.
	 *
	 * @param {?string|?number} callIdentifier Util.getCallIdentifier of the call the status came from
	 * @param {boolean} isSettling whether this status answers the question of the autostart
	 * @returns {boolean} true when the autostart may still be what turned the recorder on
	 */
	takeChance(callIdentifier, isSettling)
	{
		if (callIdentifier === null || callIdentifier === undefined || callIdentifier === '')
		{
			return false;
		}

		const isOpen = !this.#answeredCalls.has(callIdentifier);
		if (isSettling)
		{
			this.#answeredCalls.add(callIdentifier);
		}

		return isOpen;
	}
}
