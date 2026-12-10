export const MessengerConfirmStatus = Object.freeze({
	Pending: 'pending',
	Confirmed: 'confirmed',
	Declined: 'declined',
	Expired: 'expired',
	Cancelled: 'cancelled',
});

export type MessengerConfirmStatus = (typeof MessengerConfirmStatus)[keyof typeof MessengerConfirmStatus];

export const MessengerConfirmErrorCode = Object.freeze({
	RateLimited: 'rate_limited',
	Unavailable: 'unavailable',
	Forbidden: 'forbidden',
	NotFound: 'not_found',
	DeliveryFailed: 'delivery_failed',
	Unknown: 'unknown',
});

export type MessengerConfirmErrorCode = (typeof MessengerConfirmErrorCode)[keyof typeof MessengerConfirmErrorCode];

export type TerminalOutcome = Exclude<MessengerConfirmStatus, 'pending'> | MessengerConfirmErrorCode;

export type PullConfig = Record<string, unknown>;

/**
 * A created request as the server names it: every mark is in Unix seconds of the server clock.
 */
export type CreatedRequest = {
	requestId: string,
	expiresAt: number,
	resendAvailableAt: number,
	pollAfter: number,
	ttl: number | null,
	pullConfig: PullConfig | null,
};

/**
 * The current attempt with its marks moved to the client clock, so a countdown and a timer built on
 * Date.now() meet the deadline of the server.
 */
export type ScenarioAttempt = {
	requestId: string,
	expiresAt: number,
	resendAvailableAt: number,
};

export type RequestToken = {
	epoch: number,
};

export type CreationToken = {
	creation: number,
};

const getClientSeconds = (): number => Math.floor(Date.now() / 1000);

/**
 * Scenario state of the messenger confirmation. A terminal outcome freezes it, so an answer that was
 * still in flight cannot reopen the attempt. A creation replaces the attempt only once the new request
 * exists: then the epoch moves and the freeze is lifted, and until then the previous attempt stays.
 */
export class ScenarioState
{
	#epoch: number = 0;
	#creation: number = 0;
	#appliedCreation: number = 0;
	#attempt: ScenarioAttempt | null = null;
	#terminalOutcome: TerminalOutcome | null = null;
	#resendAvailableAt: number = 0;
	#clockOffset: number = 0;

	beginCreation(): CreationToken
	{
		this.#creation += 1;

		return { creation: this.#creation };
	}

	isCurrentCreation(token: CreationToken): boolean
	{
		return token.creation === this.#creation;
	}

	/**
	 * Drops the attempt together with every creation still in flight.
	 */
	leave(): CreationToken
	{
		this.#epoch += 1;
		this.#attempt = null;
		this.#terminalOutcome = null;

		return this.beginCreation();
	}

	getRequestToken(): RequestToken
	{
		return { epoch: this.#epoch };
	}

	isCurrentRequest(token: RequestToken): boolean
	{
		return token.epoch === this.#epoch;
	}

	applyAttempt(request: CreatedRequest, token: CreationToken): ScenarioAttempt | null
	{
		if (
			!this.isCurrentCreation(token)
			|| token.creation === this.#appliedCreation
			|| this.#terminalOutcome === MessengerConfirmStatus.Confirmed
		)
		{
			return null;
		}

		this.#appliedCreation = token.creation;
		this.#epoch += 1;
		this.#terminalOutcome = null;

		if (request.ttl !== null)
		{
			this.#clockOffset = request.expiresAt - request.ttl - getClientSeconds();
		}

		this.#resendAvailableAt = this.#toClientSeconds(request.resendAvailableAt);
		this.#attempt = {
			requestId: request.requestId,
			expiresAt: this.#toClientSeconds(request.expiresAt),
			resendAvailableAt: this.#resendAvailableAt,
		};

		return this.#attempt;
	}

	applyResendAvailableAt(serverSeconds: number, token: CreationToken): void
	{
		if (this.isCurrentCreation(token))
		{
			this.#resendAvailableAt = this.#toClientSeconds(serverSeconds);
		}
	}

	freeze(outcome: TerminalOutcome): boolean
	{
		if (this.isFrozen())
		{
			return false;
		}

		this.#terminalOutcome = outcome;

		return true;
	}

	isFrozen(): boolean
	{
		return this.#terminalOutcome !== null;
	}

	getTerminalOutcome(): TerminalOutcome | null
	{
		return this.#terminalOutcome;
	}

	getAttempt(): ScenarioAttempt | null
	{
		return this.#attempt;
	}

	getResendAvailableAt(): number
	{
		return this.#resendAvailableAt;
	}

	#toClientSeconds(serverSeconds: number): number
	{
		return serverSeconds - this.#clockOffset;
	}
}
