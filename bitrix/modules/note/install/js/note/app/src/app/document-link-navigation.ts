import { isNavigationFailure } from 'ui.vue3.router';
import { Type } from 'main.core';

export const NAVIGATION_TIMEOUT_MS = 15000;
// Moves learned while one article is opened; beyond this its route reads the path anew instead.
const MOVES_LIMIT = 50;

export function normalizeHash(hash)
{
	const value = Type.isString(hash) ? hash.trim() : '';
	if (value === '' || value === '#')
	{
		return '';
	}

	return value.startsWith('#') ? value : `#${value}`;
}

export class DocumentLinkNavigation
{
	#resolver;
	#chooseFullContext;
	#push;
	#notifyUnavailable;
	#reportViewed;
	#isNavigationFailure;
	#timeoutMs;
	#latestAttemptId = 0;
	#activeAttempt = null;
	#prepared = null;
	// The moves learned from the start of the latest opening until its route takes them: the article is
	// read while another one is on screen, and a move of it (or of what it lies in) concerns no article of
	// the route yet. They are handed to the route of that article once it starts to load.
	#moves = { attemptId: 0, documentId: 0, items: [], overflowed: false };

	constructor(options)
	{
		this.#resolver = options.resolver;
		this.#chooseFullContext = options.chooseFullContext;
		this.#push = options.push;
		this.#notifyUnavailable = options.notifyUnavailable;
		this.#reportViewed = options.reportViewed;
		this.#isNavigationFailure = options.isNavigationFailure ?? isNavigationFailure;
		this.#timeoutMs = Type.isNumber(options.timeoutMs) && Number.isFinite(options.timeoutMs)
			? Math.max(0, Number(options.timeoutMs))
			: NAVIGATION_TIMEOUT_MS
		;
	}

	async openInternalDocument(target)
	{
		const documentId = Number(target?.id);
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return 'rejected';
		}

		const hash = normalizeHash(target?.hash);
		const attempt = this.#beginAttempt(documentId, hash);
		const outcome = await this.#resolve(attempt);

		if (outcome.status === 'cancelled')
		{
			return 'stale';
		}

		if (outcome.status === 'timeout')
		{
			this.#notifyUnavailable();

			return 'rejected';
		}

		if (attempt.id !== this.#latestAttemptId)
		{
			return 'stale';
		}

		const resolvedStatus = outcome.status === 'resolved' ? outcome.result.status : null;
		// A refusal by rights travels to the document address just like a ready one — the page owns the
		// screen shown there. Everything else keeps the notification and stays where it is.
		if (resolvedStatus !== 'ready' && resolvedStatus !== 'access_denied')
		{
			this.#notifyUnavailable();
			this.#cancelAttemptIfCurrent(attempt.id);

			return 'rejected';
		}

		if (!this.#activeAttempt || this.#activeAttempt.id !== attempt.id)
		{
			return 'stale';
		}

		this.#activeAttempt.phase = 'navigating';
		this.#prepared = {
			attemptId: attempt.id,
			documentId,
			hash,
			result: outcome.result,
		};

		let navigationResult = null;
		try
		{
			navigationResult = await this.#push({
				name: 'document',
				params: { id: documentId },
				...(hash === '' ? {} : { hash }),
			});
		}
		catch
		{
			this.#cancelAttemptIfCurrent(attempt.id);

			return 'rejected';
		}

		if (this.#isNavigationFailure(navigationResult))
		{
			this.#cancelAttemptIfCurrent(attempt.id);

			return 'rejected';
		}

		if (attempt.id !== this.#latestAttemptId)
		{
			return 'stale';
		}

		if (resolvedStatus === 'ready')
		{
			this.#reportViewed();
		}

		this.#clearAttempt(attempt.id);

		return 'opened';
	}

	onRouteAfterEach(to, failure = null)
	{
		const attempt = this.#activeAttempt;
		if (
			!failure
			&& attempt?.phase === 'navigating'
			&& Number(to?.params?.id) === attempt.documentId
			&& normalizeHash(to?.hash) === attempt.hash
		)
		{
			return { kind: 'own_navigation', attemptId: attempt.id };
		}

		this.cancelActiveAttempt();

		return { kind: 'foreign_or_failed_navigation', attemptId: null };
	}

	finalizeRouteSync(attemptId)
	{
		if (attemptId !== null && this.#prepared?.attemptId === attemptId)
		{
			this.#prepared = null;
		}
	}

	consumePrepared(documentId, hash)
	{
		const prepared = this.#prepared;
		if (
			!prepared
			|| prepared.attemptId !== this.#latestAttemptId
			|| prepared.documentId !== Number(documentId)
			|| prepared.hash !== normalizeHash(hash)
		)
		{
			return null;
		}

		this.#prepared = null;

		return prepared.result;
	}

	cancelActiveAttempt()
	{
		this.#latestAttemptId += 1;
		this.#settleActiveAttempt({ status: 'cancelled' });
		this.#activeAttempt = null;
		this.#prepared = null;
		this.#dropMoves();
	}

	// The payload of a move of an article. Kept while an article is being opened, for its route.
	rememberMove(payload)
	{
		const moves = this.#moves;
		const opening = this.#activeAttempt !== null || this.#prepared !== null;
		if (!opening || moves.attemptId !== this.#latestAttemptId)
		{
			return;
		}

		if (moves.overflowed)
		{
			return;
		}

		if (moves.items.length >= MOVES_LIMIT)
		{
			moves.items = [];
			moves.overflowed = true;

			return;
		}

		moves.items = [...moves.items, payload];
	}

	// The moves learned while the article was opened, once, for the route of that article. `overflowed`:
	// more were learned than kept, and the move of the article may be among those lost.
	takeMoves(documentId)
	{
		const moves = this.#moves;
		if (moves.attemptId !== this.#latestAttemptId || moves.documentId !== Number(documentId))
		{
			return { items: [], overflowed: false };
		}

		const { items, overflowed } = moves;
		this.#dropMoves();

		return { items, overflowed };
	}

	#dropMoves()
	{
		this.#moves = { attemptId: 0, documentId: 0, items: [], overflowed: false };
	}

	#beginAttempt(documentId, hash)
	{
		this.cancelActiveAttempt();
		const attempt = {
			id: ++this.#latestAttemptId,
			documentId,
			hash,
			phase: 'resolving',
			timer: null,
			settle: null,
		};
		this.#activeAttempt = attempt;
		this.#moves = { attemptId: attempt.id, documentId, items: [], overflowed: false };

		return attempt;
	}

	#resolve(attempt)
	{
		return new Promise((resolve) => {
			const activeAttempt = this.#activeAttempt;
			if (!activeAttempt || activeAttempt.id !== attempt.id)
			{
				resolve({ status: 'cancelled' });

				return;
			}

			activeAttempt.settle = resolve;
			activeAttempt.timer = setTimeout(() => {
				if (this.#activeAttempt?.id !== attempt.id)
				{
					return;
				}

				this.#settleActiveAttempt({ status: 'timeout' });
				this.#latestAttemptId += 1;
				this.#activeAttempt = null;
				this.#prepared = null;
			}, this.#timeoutMs);

			void this.#resolver
				.resolve(attempt.documentId, {
					fullContext: Boolean(this.#chooseFullContext(attempt.documentId)),
				})
				.then(
					(result) => this.#settleAttempt(attempt.id, { status: 'resolved', result }),
					() => this.#settleAttempt(attempt.id, { status: 'error' }),
				)
			;
		});
	}

	#settleAttempt(attemptId, outcome)
	{
		if (this.#activeAttempt?.id === attemptId)
		{
			this.#settleActiveAttempt(outcome);
		}
	}

	#settleActiveAttempt(outcome)
	{
		const attempt = this.#activeAttempt;
		if (!attempt)
		{
			return;
		}

		if (attempt.timer !== null)
		{
			clearTimeout(attempt.timer);
			attempt.timer = null;
		}

		const settle = attempt.settle;
		attempt.settle = null;
		settle?.(outcome);
	}

	#cancelAttemptIfCurrent(attemptId)
	{
		if (this.#activeAttempt?.id === attemptId)
		{
			this.cancelActiveAttempt();
		}
	}

	#clearAttempt(attemptId)
	{
		if (this.#activeAttempt?.id === attemptId)
		{
			this.#settleActiveAttempt({ status: 'cancelled' });
			this.#activeAttempt = null;
		}

		if (this.#prepared?.attemptId === attemptId)
		{
			this.#prepared = null;
		}
	}
}
