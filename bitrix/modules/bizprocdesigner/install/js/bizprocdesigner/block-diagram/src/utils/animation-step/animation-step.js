// Keep the fallback well above the 0.7s opacity transition so normal transitions finish first.
// It advances steps whose elements never transition, such as culled blocks or unchanged items.
export const ANIMATION_STEP_FALLBACK_MS = 1200;

export type AdvanceHandler = () => void;

export type AnimationStepControllerOptions = {
	fallbackMs?: number,
	onAdvance?: AdvanceHandler | null,
	setTimeoutFn?: typeof setTimeout,
	clearTimeoutFn?: typeof clearTimeout,
};

/**
 * Advance each step once using a monotonic token: the first transition or fallback timer wins.
 * Transition components match elements to steps; injected timers keep this controller independent of the DOM.
 */
export class AnimationStepController
{
	#token: number = 0;
	#settledToken: number = 0;
	#timerId: number | null = null;
	#fallbackMs: number;
	#onAdvance: AdvanceHandler | null;
	#setTimeoutFn: typeof setTimeout;
	#clearTimeoutFn: typeof clearTimeout;

	constructor(options: AnimationStepControllerOptions = {})
	{
		const {
			fallbackMs = ANIMATION_STEP_FALLBACK_MS,
			onAdvance = null,
			// Bind native timers to the global object to avoid Illegal invocation errors.
			// Injected test timers override these defaults.
			setTimeoutFn = globalThis.setTimeout.bind(globalThis),
			clearTimeoutFn = globalThis.clearTimeout.bind(globalThis),
		} = options;

		this.#fallbackMs = fallbackMs;
		this.#onAdvance = onAdvance;
		this.#setTimeoutFn = setTimeoutFn;
		this.#clearTimeoutFn = clearTimeoutFn;
	}

	setAdvanceHandler(onAdvance: AdvanceHandler | null): void
	{
		this.#onAdvance = onAdvance;
	}

	get currentToken(): number
	{
		return this.#token;
	}

	/**
	 * Start a new token and arm its fallback timer, cancelling the previous unfinished step.
	 */
	openStep(): number
	{
		this.#clearTimer();
		this.#token += 1;
		const token: number = this.#token;
		this.#timerId = this.#setTimeoutFn((): void => {
			this.#settle(token);
		}, this.#fallbackMs);

		return token;
	}

	/**
	 * Advance only the current unfinished token and return whether it advanced.
	 */
	settle(token: number): boolean
	{
		return this.#settle(token);
	}

	#settle(token: number): boolean
	{
		if (token !== this.#token)
		{
			// Ignore a token from an earlier step.
			return false;
		}

		if (this.#settledToken >= token)
		{
			// The transition or timer has already advanced this step.
			return false;
		}

		this.#settledToken = token;
		this.#clearTimer();
		this.#onAdvance?.();

		return true;
	}

	#clearTimer(): void
	{
		if (this.#timerId !== null)
		{
			this.#clearTimeoutFn(this.#timerId);
			this.#timerId = null;
		}
	}

	stop(): void
	{
		this.#clearTimer();
		this.#token = 0;
		this.#settledToken = 0;
	}
}
