import {
	createFailure,
	isFailure,
	MessengerConfirmApi,
	type MessengerConfirmFailure,
	type RequestStatus,
} from './api';
import { MessengerConfirmCoordinator } from './coordinator';
import {
	MessengerConfirmErrorCode,
	MessengerConfirmStatus,
	ScenarioState,
	type CreatedRequest,
	type CreationToken,
	type RequestToken,
	type TerminalOutcome,
} from './state';

export type AttemptSnapshot = {
	status: typeof MessengerConfirmStatus.Pending,
	expiresAt: number,
	resendAvailableAt: number,
};

export type FailedStatus = Exclude<MessengerConfirmStatus, 'pending' | 'confirmed'>;

export type ErrorSnapshot = {
	code: MessengerConfirmErrorCode,
	message: string | null,
	resendAvailableAt: number | null,
	isAttemptKept: boolean,
};

export type RuntimeEvents = {
	onAttempt?: (attempt: AttemptSnapshot) => void,
	onFailure?: (status: FailedStatus) => void,
	onError?: (error: ErrorSnapshot) => void,
	onConfirmed?: (code: string) => void,
};

export type RuntimeOptions = {
	events?: RuntimeEvents,
};

// Keeps a status read within the lifetime of a code handed out after the confirmation.
const MAX_UNKNOWN_READ_POLL_AFTER_SECONDS = 20;

const toFailure = (rejection: unknown): MessengerConfirmFailure => (
	isFailure(rejection) ? rejection : createFailure(MessengerConfirmErrorCode.Unknown)
);

/**
 * Lifecycle of the messenger confirmation: creates a request, reads its status behind every trigger
 * of the coordinator and finishes the login once with the code of the latest answer. It owns no
 * markup and reaches the screen through the events only.
 */
export class MessengerConfirmRuntime
{
	#events: RuntimeEvents;
	#api: MessengerConfirmApi;
	#state: ScenarioState;
	#coordinator: MessengerConfirmCoordinator;
	#pendingCreation: CreationToken | null = null;
	#pollAfter: number = 0;
	#unknownReadCount: number = 0;
	#pendingRead: RequestToken | null = null;
	#hasDeferredRead: boolean = false;
	#isCompleting: boolean = false;

	constructor(options: RuntimeOptions = {})
	{
		this.#events = options.events ?? {};
		this.#api = new MessengerConfirmApi();
		this.#state = new ScenarioState();

		this.#coordinator = new MessengerConfirmCoordinator({
			onStatusCheck: () => this.#readStatus(),
		});
	}

	/**
	 * Creates a new request: the first one or a resend. The previous attempt is still read until the new
	 * request exists, and it is kept when the creation fails; once replaced, its late answers are ignored.
	 */
	start(): Promise<void>
	{
		if (this.#isCompleting)
		{
			return Promise.resolve();
		}

		const token = this.#state.beginCreation();
		this.#pendingCreation = token;

		return this.#api.sendRequest().then(
			(request: CreatedRequest) => this.#applyCreatedRequest(request, token),
			(rejection: unknown) => this.#applyCreationFailure(toFailure(rejection), token),
		);
	}

	/**
	 * Leaves the method: stops every trigger and cancels a pending request. A request that the server
	 * reports as already confirmed still finishes the login with the code of a fresh status read.
	 * Never rejects: a failed cancellation must not block the transition.
	 */
	async cancel(): Promise<void>
	{
		const attempt = this.#state.isFrozen() ? null : this.#state.getAttempt();
		this.#pendingCreation = null;
		this.#pendingRead = null;
		this.#hasDeferredRead = false;
		this.#coordinator.stop();
		const token = this.#state.leave();

		if (attempt === null)
		{
			return;
		}

		const code = await this.#cancelAndReadCode(attempt.requestId).catch(() => null);

		if (code !== null && this.#state.isCurrentCreation(token))
		{
			this.#complete(code);
		}
	}

	#applyCreatedRequest(request: CreatedRequest, token: CreationToken): void
	{
		const isCurrentCreation = this.#settleCreation(token);
		const attempt = isCurrentCreation && !this.#isCompleting ? this.#state.applyAttempt(request, token) : null;

		if (attempt === null)
		{
			// Nobody waits for this card any more: the user has left, asked for another request or is logged in.
			this.#api.cancelRequest(request.requestId).catch(() => {});

			return;
		}

		this.#hasDeferredRead = false;
		this.#pendingRead = null;
		this.#pollAfter = request.pollAfter;
		this.#unknownReadCount = 0;
		this.#coordinator.start({
			requestId: attempt.requestId,
			expiresAt: attempt.expiresAt,
			pollAfter: request.pollAfter,
			pullConfig: request.pullConfig,
		});

		this.#events.onAttempt?.({
			status: MessengerConfirmStatus.Pending,
			expiresAt: attempt.expiresAt,
			resendAvailableAt: attempt.resendAvailableAt,
		});
	}

	#applyCreationFailure(failure: MessengerConfirmFailure, token: CreationToken): void
	{
		if (!this.#settleCreation(token))
		{
			return;
		}

		if (failure.resendAvailableAt !== null)
		{
			this.#state.applyResendAvailableAt(failure.resendAvailableAt, token);
		}

		const attempt = this.#state.getAttempt();
		const isAttemptKept = (
			attempt !== null
			&& !this.#state.isFrozen()
			&& attempt.expiresAt > Math.floor(Date.now() / 1000)
		);
		this.#emitError(failure, isAttemptKept);

		if (this.#hasDeferredRead && this.#pendingRead === null)
		{
			this.#hasDeferredRead = false;
			this.#readStatus();
		}
	}

	#settleCreation(token: CreationToken): boolean
	{
		if (!this.#state.isCurrentCreation(token))
		{
			return false;
		}

		this.#pendingCreation = null;

		return true;
	}

	async #readStatus(): Promise<void>
	{
		const attempt = this.#state.getAttempt();
		const token = this.#state.getRequestToken();

		if (attempt === null || this.#state.isFrozen())
		{
			return;
		}

		// A read waits for the creation in flight: it is dropped once the new request replaces the attempt.
		if (this.#pendingRead !== null || this.#pendingCreation !== null)
		{
			this.#hasDeferredRead = true;

			return;
		}

		this.#pendingRead = token;

		try
		{
			this.#applyStatus(await this.#api.readStatus(attempt.requestId), token);
		}
		catch (rejection)
		{
			this.#applyReadFailure(toFailure(rejection), token);
		}
		finally
		{
			// A late answer from a replaced attempt must not release the new attempt's read latch.
			if (this.#pendingRead === token)
			{
				this.#pendingRead = null;

				if (this.#hasDeferredRead)
				{
					this.#hasDeferredRead = false;
					this.#readStatus();
				}
			}
		}
	}

	#applyStatus(result: RequestStatus, token: RequestToken): void
	{
		if (!this.#state.isCurrentRequest(token) || this.#state.isFrozen())
		{
			return;
		}

		this.#applyPace(result.pollAfter);

		if (result.status === MessengerConfirmStatus.Pending)
		{
			return;
		}

		if (result.status !== MessengerConfirmStatus.Confirmed)
		{
			this.#finish(result.status);
			this.#events.onFailure?.(result.status);

			return;
		}

		// The code is handed out for a short while after the confirmation only.
		if (result.code === null)
		{
			this.#finish(MessengerConfirmStatus.Expired);
			this.#events.onFailure?.(MessengerConfirmStatus.Expired);

			return;
		}

		this.#finish(MessengerConfirmStatus.Confirmed);
		this.#complete(result.code);
	}

	#applyReadFailure(failure: MessengerConfirmFailure, token: RequestToken): void
	{
		if (!this.#state.isCurrentRequest(token) || this.#state.isFrozen())
		{
			return;
		}

		// A rejection without a verdict of the server keeps the attempt: the next trigger reads again, later.
		if (failure.code === MessengerConfirmErrorCode.Unknown)
		{
			this.#slowDownPace();

			return;
		}

		this.#finish(failure.code);
		this.#emitError(failure);
	}

	#applyPace(serverPollAfter: number | null): void
	{
		const isSlowedDown = this.#unknownReadCount > 0;
		this.#unknownReadCount = 0;

		if (serverPollAfter !== null)
		{
			this.#pollAfter = serverPollAfter;
		}

		if (serverPollAfter !== null || isSlowedDown)
		{
			this.#coordinator.updatePollAfter(this.#pollAfter);
		}
	}

	#slowDownPace(): void
	{
		this.#unknownReadCount += 1;

		const pollAfter = Math.min(this.#pollAfter * (2 ** this.#unknownReadCount), MAX_UNKNOWN_READ_POLL_AFTER_SECONDS);
		this.#coordinator.updatePollAfter(Math.max(this.#pollAfter, pollAfter));
	}

	async #cancelAndReadCode(requestId: string): Promise<string | null>
	{
		if (await this.#api.cancelRequest(requestId) !== MessengerConfirmStatus.Confirmed)
		{
			return null;
		}

		const result = await this.#api.readStatus(requestId);

		return result.status === MessengerConfirmStatus.Confirmed ? result.code : null;
	}

	#finish(outcome: TerminalOutcome): void
	{
		this.#state.freeze(outcome);
		this.#coordinator.stop();
	}

	#complete(code: string): void
	{
		if (this.#isCompleting)
		{
			return;
		}

		this.#isCompleting = true;
		this.#events.onConfirmed?.(code);
	}

	#emitError(failure: MessengerConfirmFailure, isAttemptKept: boolean = false): void
	{
		this.#events.onError?.({
			code: failure.code,
			message: failure.serverMessage,
			resendAvailableAt: failure.resendAvailableAt === null ? null : this.#state.getResendAvailableAt(),
			isAttemptKept,
		});
	}
}
