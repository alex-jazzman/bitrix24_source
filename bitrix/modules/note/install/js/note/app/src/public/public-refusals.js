import { Type } from 'main.core';
import { EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE, REFUSAL_REJECT, REFUSAL_RETRY } from 'note.client';

import { showAccessDeniedDialog } from './access-denied-dialog';

// The three refusal codes of the public layer. Their source of truth is the server dictionary of
// the public controllers; the frontend keeps them in this one place, and both the interception
// below and the password window read them from here.
export const PASSWORD_REQUIRED_CODE = 'NOTE_EXTERNAL_ACCESS_PASSWORD_REQUIRED';
export const ACCESS_DENIED_CODE = 'NOTE_EXTERNAL_ACCESS_DENIED';
export const NOT_FOUND_CODE = 'NOTE_EXTERNAL_ACCESS_NOT_FOUND';

// The confirming request of the password window answers with the very same codes, and it is
// the window that reads its answer (the miss counter, the captcha verdict). Letting it through the
// interception would make the window raise itself over its own refusal.
export const CONFIRM_ACTION = 'note.external.PasswordController.confirm';

// The cheapest read of the circuit, used to ask the link what it thinks of this visitor now. The
// answer of interest is the refusal, not the card: "the password is required" and "the link is gone"
// are two different fates, and the filter of the public namespace is what tells them apart. Written
// beside the codes it is asked about, so a rename of the action cannot leave the question behind.
export const ACCESS_PROBE_ACTION = 'note.external.CollectionController.get';

/**
 * The one place where a refusal of the public layer turns into a screen. The client publishes
 * the refusal and repeats the interrupted request; which of the three codes means what is
 * decided here, and every request of the circuit passes through this single point instead of
 * repeating the check at each call site.
 *
 * The three codes are not three flavours of the same thing:
 * - password required - the session has no confirmation (or has just lost it). The window goes over
 *   whatever is on the screen, what was already read stays where it is, and the interrupted request
 *   repeats itself once the password is right.
 * - access denied - the link gives nothing any more. Uncloseable window, nothing repeats.
 * - not found - NOT a loss of access. The shell and the tree stay on the screen, the visitor only
 *   gets told this particular document is not there.
 * - the tree is too large - NOT a loss of access either, and not a failure of the page: the knowledge
 *   base is simply too big to draw the contents panel for. Everything else - the article, the list of
 *   articles, the files - keeps working, so the visitor is told about the panel and nothing else.
 */
export class PublicRefusalRouter
{
	#requestPassword: () => Promise<boolean>;
	#notifyNotFound: () => void;
	#notifyTreeTooLarge: () => void;
	// One confirmation for all the requests a single refusal wave interrupts: several failing at once
	// must raise one window, not one window each, and all of them wait for the same answer.
	#pendingConfirmation: Promise<string> | null = null;

	constructor(
		{ requestPassword, notifyNotFound, notifyTreeTooLarge }: {
			requestPassword: () => Promise<boolean>,
			notifyNotFound: () => void,
			notifyTreeTooLarge?: () => void,
		},
	)
	{
		this.#requestPassword = Type.isFunction(requestPassword)
			? requestPassword
			: () => Promise.resolve(false)
		;
		this.#notifyNotFound = Type.isFunction(notifyNotFound) ? notifyNotFound : () => {};
		this.#notifyTreeTooLarge = Type.isFunction(notifyTreeTooLarge) ? notifyTreeTooLarge : () => {};
	}

	handle(error: Object, action: string): Promise<string> | string
	{
		if (action === CONFIRM_ACTION)
		{
			return REFUSAL_REJECT;
		}

		const codes = Array.isArray(error?.codes) ? error.codes : [];

		// Checked before the password: a revoked link answers "denied" and asking for a password over
		// it would send the visitor to type into a window that can no longer let him in.
		if (codes.includes(ACCESS_DENIED_CODE))
		{
			showAccessDeniedDialog();

			return REFUSAL_REJECT;
		}

		if (codes.includes(NOT_FOUND_CODE))
		{
			this.#notifyNotFound();

			return REFUSAL_REJECT;
		}

		if (codes.includes(EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE))
		{
			this.#notifyTreeTooLarge();

			return REFUSAL_REJECT;
		}

		if (!codes.includes(PASSWORD_REQUIRED_CODE))
		{
			// Anything else - a network failure, a server error - is not ours: the caller reports it
			// the way it always did.
			return REFUSAL_REJECT;
		}

		return this.#confirmOnce();
	}

	#confirmOnce(): Promise<string>
	{
		if (this.#pendingConfirmation)
		{
			return this.#pendingConfirmation;
		}

		const pending = Promise.resolve()
			.then(() => this.#requestPassword())
			.then((isConfirmed: boolean): string => (isConfirmed === true ? REFUSAL_RETRY : REFUSAL_REJECT))
			.catch((): string => REFUSAL_REJECT)
		;

		this.#pendingConfirmation = pending;
		// Released only after the wave has settled, so a later refusal raises the window again
		// instead of reusing an answer that is already spent.
		void pending.then(() => {
			if (this.#pendingConfirmation === pending)
			{
				this.#pendingConfirmation = null;
			}

			return null;
		});

		return pending;
	}
}
