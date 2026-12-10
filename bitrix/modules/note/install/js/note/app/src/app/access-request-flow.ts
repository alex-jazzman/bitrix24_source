import { Loc, Type } from 'main.core';

import { AccessRequestApi } from '../services/access-request-api.ts';
import { formatRetryDelay, toWholeSeconds } from '../lib/retry-delay.ts';

const ERROR_ALREADY_HAS_ACCESS = 'NOTE_ACCESS_REQUEST_ALREADY_HAS_ACCESS';
const ERROR_UNAVAILABLE = 'NOTE_ACCESS_REQUEST_UNAVAILABLE';
const ERROR_NO_RECIPIENTS = 'NOTE_ACCESS_REQUEST_NO_RECIPIENTS';
const ERROR_RATE_LIMITED = 'NOTE_ACCESS_REQUEST_RATE_LIMITED';
const ERROR_TOO_MANY_OPEN = 'NOTE_ACCESS_REQUEST_TOO_MANY_OPEN';

// Personal-channel command the sidebar re-emits on the shared bus when an open request of the reader
// was closed without a grant (AC-019). Spelled out here for the same reason as the access cascade:
// note.sidebar publishes the bus, not the command vocabulary.
const PULL_COMMAND_DOCUMENT_ACCESS_REQUEST_CLOSED = 'documentAccessRequestClosed';

// The rights snapshot and the read are different calls with their own checks and their own
// caching, so they can disagree. One reread settles an honest disagreement; a second one would
// only start trading the same pair of requests with the server for as long as the reader stays.
const MAX_REREADS_PER_REFUSAL = 1;

const COUNTDOWN_INTERVAL_MS = 1000;
const MS_IN_SECOND = 1000;

/**
 * Everything the refusal screen needs to know and to do, kept apart from the screen that draws it.
 *
 * Two things live here because neither belongs to a component. The first is the opening: every
 * snapshot and every submission is tied to one opening of one article, and an answer that arrives
 * after the reader has moved on changes nothing - not the flags, not the button, not a notification,
 * not the route. Comparing the article id alone would not do it, since A -> B -> A is a new opening
 * of the same article. The second is that the flags only draw: the server rechecks everything on
 * every call, so its answer outranks the flag the screen was showing a moment ago.
 */
export class AccessRequestFlow
{
	#api;
	#applyState;
	#reloadDocument;
	#notify;
	#openingSeq = 0;
	#openingId = 0;
	#snapshotSeq = 0;
	#hasSnapshot = false;
	#docId = 0;
	#submitting = false;
	#deadlineAt = 0;
	#timer = null;
	#rereadCount = 0;
	#rereadDocId = 0;
	#awaitingRereadOutcome = false;
	#rereadHandover = false;

	constructor(options = {})
	{
		this.#api = options.api ?? new AccessRequestApi();
		this.#applyState = options.applyState;
		this.#reloadDocument = options.reloadDocument;
		this.#notify = options.notify;
	}

	/**
	 * A fresh opening of an article the reader was just refused. Until the snapshot answers the screen
	 * waits: showing the button, or its absence, would be a lie in half the openings.
	 */
	begin(docId)
	{
		// The opening ends here, but what the previous one asked for is not forgotten: this opening may
		// be the very refusal its reread was waiting for, and only #countRefusalAfterReread() may say so.
		this.#endOpening();

		const normalizedDocId = Number(docId);
		if (!Number.isInteger(normalizedDocId) || normalizedDocId <= 0)
		{
			return;
		}

		this.#countRefusalAfterReread(normalizedDocId);
		this.#openingId = ++this.#openingSeq;
		this.#docId = normalizedDocId;
		this.#applyState({
			accessRequestLoading: true,
			accessRequestSubmitting: false,
			accessRequestAvailable: false,
			accessRequestRequested: false,
			accessRequestRetryAfterSeconds: 0,
		});

		void this.#loadSnapshot(normalizedDocId, this.#openingId);
	}

	async submit()
	{
		const openingId = this.#openingId;
		const docId = this.#docId;
		if (openingId === 0 || docId <= 0 || this.#submitting)
		{
			return;
		}

		this.#submitting = true;
		this.#applyState({ accessRequestSubmitting: true });

		try
		{
			await this.#api.requestAccess(docId);
			if (!this.#isActual(openingId))
			{
				return;
			}

			this.#submitting = false;
			this.#stopCountdown();
			this.#applyState({
				accessRequestSubmitting: false,
				accessRequestRequested: true,
				accessRequestRetryAfterSeconds: 0,
			});
		}
		catch (error)
		{
			if (!this.#isActual(openingId))
			{
				return;
			}

			this.#submitting = false;
			this.#applyFailure(error, openingId);
		}
	}

	/**
	 * The request of this opening was closed without a grant - declined, expired, gone with the
	 * article. The event says which article and nothing else, so the screen is rebuilt from a fresh
	 * snapshot: a countdown, an active button or the unavailable state all come from the server, and
	 * none is inferred from the event.
	 *
	 * Only the opening on screen listens: an event for another article, or one that arrives after the
	 * reader has left ({@see cancel()}), changes nothing. A request in flight is left to answer for
	 * itself - it is about to open the next request, and its answer is what the screen should show.
	 */
	handlePullEvent(event)
	{
		const data = Type.isFunction(event?.getData) ? event.getData() : null;
		if (data?.command !== PULL_COMMAND_DOCUMENT_ACCESS_REQUEST_CLOSED)
		{
			return;
		}

		const params = Type.isPlainObject(data.params) ? data.params : {};
		const docId = Number(params.documentId);
		if (this.#openingId === 0 || docId !== this.#docId || this.#submitting)
		{
			return;
		}

		// Before the opening's own snapshot has drawn anything the screen is still waiting, and a lost
		// reread must not leave it waiting for good.
		void this.#loadSnapshot(docId, this.#openingId, { keepOnFailure: this.#hasSnapshot });
	}

	/**
	 * The opening is over: leaving the page stops answers from being applied and drops the local
	 * countdown. A request the server has already accepted is not withdrawn - coming back reads its
	 * state from a new snapshot.
	 */
	cancel()
	{
		this.#endOpening();

		// The reread is asked for by handing the article back to the application, which closes the
		// opening before it reads it again - that one close is the reread itself and is not the end of
		// it. Every other close is: the reread either brought the article up, or the reader left, and
		// in both cases the count it spent must not be charged to the next refusal of the same article.
		if (this.#rereadHandover)
		{
			return;
		}

		this.#awaitingRereadOutcome = false;
		this.#rereadCount = 0;
		this.#rereadDocId = 0;
	}

	#endOpening()
	{
		this.#openingId = 0;
		this.#docId = 0;
		this.#submitting = false;
		this.#hasSnapshot = false;
		this.#stopCountdown();
	}

	/**
	 * @param options.keepOnFailure a reread of the screen already on display keeps what it shows when
	 *        the snapshot does not arrive: a lost answer is not news about the request.
	 */
	async #loadSnapshot(docId, openingId, options = {})
	{
		// Several reads of one opening may be under way at once (the opening itself, then a close
		// event); only the latest one may draw, whichever order they come back in.
		const snapshotSeq = ++this.#snapshotSeq;
		let snapshot = null;
		try
		{
			snapshot = await this.#api.getSnapshot(docId);
		}
		catch
		{
			snapshot = null;
		}

		if (!this.#isActual(openingId) || snapshotSeq !== this.#snapshotSeq)
		{
			return;
		}

		if (snapshot === null && options.keepOnFailure === true)
		{
			return;
		}

		this.#hasSnapshot = true;

		// A snapshot that never arrived is not a reason to offer a button that would fail anyway.
		if (snapshot === null)
		{
			this.#applyState({
				accessRequestLoading: false,
				accessRequestAvailable: false,
				accessRequestRequested: false,
				accessRequestRetryAfterSeconds: 0,
			});

			return;
		}

		// Access granted between the read and this answer: read the article again instead of asking
		// for what the reader already has. The flags play no part in this branch, and only the reread,
		// which the server checks again, decides whether the article is shown.
		if (snapshot.canView)
		{
			if (this.#rereadCount >= MAX_REREADS_PER_REFUSAL)
			{
				// The reread this flow asked for came back refused, and the snapshot still says the
				// reader may view the article. Asking again would repeat that exchange forever, so the
				// screen stays and says the article could not be opened.
				this.#applyState({
					accessRequestLoading: false,
					accessRequestAvailable: false,
					accessRequestRequested: false,
					accessRequestRetryAfterSeconds: 0,
				});
				this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_OPEN_FAILED');

				return;
			}

			this.#rereadCount += 1;
			this.#rereadDocId = docId;
			this.#awaitingRereadOutcome = true;
			this.#applyState({ accessRequestLoading: false });
			this.#rereadHandover = true;
			try
			{
				this.#reloadDocument();
			}
			finally
			{
				this.#rereadHandover = false;
			}

			return;
		}

		this.#applyState({
			accessRequestLoading: false,
			accessRequestAvailable: snapshot.available,
			accessRequestRequested: snapshot.requested,
			accessRequestRetryAfterSeconds: 0,
		});

		// An open request outranks the wait on screen, and a wait nobody can see is a timer that
		// redraws the page once a second for nothing. The server hands out both after a request is
		// accepted, so this is the state a reload lands in most often.
		if (snapshot.requested)
		{
			this.#stopCountdown();
		}
		else
		{
			this.#startCountdown(snapshot.retryAfterSeconds, openingId);
		}
	}

	/**
	 * A refusal that follows a reread this flow asked for is the same refusal over again. Any other
	 * opening - a navigation, a rights cascade, a reader who came back - starts the count afresh and
	 * gets its own reread.
	 */
	#countRefusalAfterReread(docId)
	{
		const isOutcomeOfOwnReread = this.#awaitingRereadOutcome && this.#rereadDocId === docId;
		this.#awaitingRereadOutcome = false;
		this.#rereadHandover = false;
		if (!isOutcomeOfOwnReread)
		{
			this.#rereadCount = 0;
			this.#rereadDocId = 0;
		}
	}

	#applyFailure(error, openingId)
	{
		const code = String(error?.code || '');
		const customData = Type.isPlainObject(error?.customData) ? error.customData : {};

		if (code === ERROR_ALREADY_HAS_ACCESS)
		{
			this.#applyState({ accessRequestSubmitting: false });
			this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_ALREADY');
			this.#reloadDocument();

			return;
		}

		if (code === ERROR_RATE_LIMITED)
		{
			const seconds = toWholeSeconds(customData.retryAfterSeconds);
			// The wait is served, not counted: a refused attempt neither opens a request nor moves the
			// server's own step, so `requested` stays as it was.
			this.#applyState({ accessRequestSubmitting: false });
			this.#showMessage(
				'NOTE_APP_ACCESS_REQUEST_ERROR_RATE_LIMITED',
				{ '#TIME#': formatRetryDelay(seconds) },
			);
			this.#startCountdown(seconds, openingId);

			return;
		}

		// Not a wait: the cap frees up when the requests already sent are answered, and no countdown
		// can say when that will be. The button goes away instead of inviting a press the server would
		// refuse again, and what the reader is waiting for is said by the refusal itself - that phrase
		// belongs to the action and has no copy here.
		if (code === ERROR_TOO_MANY_OPEN)
		{
			this.#applyState({ accessRequestSubmitting: false, accessRequestAvailable: false });
			this.#showServerMessage(error);

			return;
		}

		if (code === ERROR_UNAVAILABLE && customData.retryable === true)
		{
			this.#applyState({ accessRequestSubmitting: false });
			this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');

			return;
		}

		if (code === ERROR_UNAVAILABLE || code === ERROR_NO_RECIPIENTS)
		{
			this.#applyState({ accessRequestSubmitting: false, accessRequestAvailable: false });
			this.#showMessage(
				code === ERROR_NO_RECIPIENTS
					? 'NOTE_APP_ACCESS_REQUEST_ERROR_NO_RECIPIENTS'
					: 'NOTE_APP_ACCESS_REQUEST_ERROR_UNAVAILABLE',
			);

			return;
		}

		this.#applyState({ accessRequestSubmitting: false });
		this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');
	}

	/**
	 * Counted from the moment the wait was handed over rather than by subtracting one per tick, so a
	 * throttled timer or a tab that came back from the background shows the time that is actually left.
	 */
	#startCountdown(seconds, openingId)
	{
		this.#stopCountdown();

		const total = toWholeSeconds(seconds);
		if (total <= 0)
		{
			this.#applyState({ accessRequestRetryAfterSeconds: 0 });

			return;
		}

		this.#deadlineAt = Date.now() + (total * MS_IN_SECOND);
		this.#applyState({ accessRequestRetryAfterSeconds: total });
		this.#timer = setInterval(() => this.#tick(openingId), COUNTDOWN_INTERVAL_MS);
	}

	#tick(openingId)
	{
		if (!this.#isActual(openingId))
		{
			this.#stopCountdown();

			return;
		}

		const remaining = Math.max(0, Math.ceil((this.#deadlineAt - Date.now()) / MS_IN_SECOND));
		this.#applyState({ accessRequestRetryAfterSeconds: remaining });

		if (remaining === 0)
		{
			this.#stopCountdown();
		}
	}

	#stopCountdown()
	{
		if (this.#timer !== null)
		{
			clearInterval(this.#timer);
			this.#timer = null;
		}

		this.#deadlineAt = 0;
	}

	// Everything this flow has to say is the answer to an attempt that did not work out, so the
	// message is categorized as an error unless a caller says otherwise.
	#showMessage(phraseCode, replacements = null, category = 'error')
	{
		const message = Loc.getMessage(phraseCode, replacements) || '';
		if (message !== '')
		{
			this.#notify(message, category);
		}
	}

	// The text of a refusal the server explains in its own words. The generic message stands in only
	// when nothing came with it, so a portal missing the phrase still says something.
	#showServerMessage(error)
	{
		const message = Type.isStringFilled(error?.message) ? error.message : '';
		if (message === '')
		{
			this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');

			return;
		}

		this.#notify(message, 'error');
	}

	#isActual(openingId)
	{
		return openingId !== 0 && openingId === this.#openingId;
	}
}
