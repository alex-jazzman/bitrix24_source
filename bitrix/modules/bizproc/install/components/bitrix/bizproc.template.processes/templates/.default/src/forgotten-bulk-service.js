import { Type } from 'main.core';

const START_ACTION_NAME = 'startForgottenBulkAction';
const RESULT_ACTION_NAME = 'getForgottenBulkActionResult';

const DEFAULT_POLL_INTERVAL = 2000;
const DEFAULT_POLL_TIMEOUT = 600_000;

/** The code the transport of main.core puts on a request that has not reached an answer of the action. */
const TRANSPORT_ERROR_CODE = 'NETWORK_ERROR';

export type BulkOperation = 'stop' | 'delegate';

export type BulkRequest = {
	templateId: number,
	workflowIds: string[],
	operation: BulkOperation,
	toUserId?: number,
};

export type BulkOutcome = {
	total: number,
	processed: number,
	failed: number,
};

/** NETWORK - no answer of the action or an answer of another shape; TIMEOUT - no result in time. */
export type BulkError = {
	code: string,
	message: string,
};

type ForgottenBulkServiceOptions = {
	componentName: string,
	pollInterval?: number,
	pollTimeout?: number,
};

/**
 * Starts a bulk action over the forgotten processes of a template with one request and asks for its result
 * until the action is done. A question is asked only after the previous one has been answered.
 */
export class ForgottenBulkService
{
	#componentName: string;
	#pollInterval: number;
	#pollTimeout: number;

	#timers: Set<number> = new Set();
	// a wait belongs to the generation it was started in; stop() moves the generation on
	#generation: number = 0;

	constructor(options: ForgottenBulkServiceOptions)
	{
		this.#componentName = options.componentName;
		this.#pollInterval = Type.isNumber(options.pollInterval) ? options.pollInterval : DEFAULT_POLL_INTERVAL;
		this.#pollTimeout = Type.isNumber(options.pollTimeout) ? options.pollTimeout : DEFAULT_POLL_TIMEOUT;
	}

	/** Resolves the id of the job of the action; rejects with a BulkError. */
	start(request: BulkRequest): Promise<number>
	{
		const data = {
			templateId: request.templateId,
			workflowIds: [...request.workflowIds],
			operation: request.operation,
		};

		if (Type.isNumber(request.toUserId))
		{
			data.toUserId = request.toUserId;
		}

		return this.#run(START_ACTION_NAME, data).then((answer) => {
			const jobId = Number(answer?.jobId);

			if (!Number.isInteger(jobId) || jobId <= 0)
			{
				throw networkError();
			}

			return jobId;
		});
	}

	/** Resolves the numbers of the done action; rejects with a BulkError. */
	waitResult(jobId: number): Promise<BulkOutcome>
	{
		const generation = this.#generation;

		return new Promise((resolve, reject) => {
			let settled = false;
			let nextQuestion: ?number = null;

			const isOver = (): boolean => settled || generation !== this.#generation;

			const finish = (handler: (value: any) => void, value: any): void => {
				if (isOver())
				{
					return;
				}

				settled = true;
				this.#clearTimer(deadline);
				this.#clearTimer(nextQuestion);
				handler(value);
			};

			const ask = (): void => {
				nextQuestion = null;

				if (isOver())
				{
					return;
				}

				this.#run(RESULT_ACTION_NAME, { jobId })
					.then((answer) => {
						if (isOver())
						{
							return;
						}

						const outcome = readOutcome(answer);

						if (outcome === null)
						{
							nextQuestion = this.#setTimer(ask, this.#pollInterval);
						}
						else
						{
							finish(resolve, outcome);
						}
					})
					.catch((error: BulkError) => finish(reject, error))
				;
			};

			const deadline = this.#setTimer(
				() => finish(reject, { code: 'TIMEOUT', message: '' }),
				this.#pollTimeout,
			);
			nextQuestion = this.#setTimer(ask, this.#pollInterval);
		});
	}

	/** Ends every wait without calling its handlers. */
	stop(): void
	{
		this.#generation++;
		this.#timers.forEach((timer) => clearTimeout(timer));
		this.#timers.clear();
	}

	/** Resolves the data of the answer; rejects with a BulkError. */
	#run(actionName: string, data: Object): Promise<any>
	{
		return BX.ajax.runComponentAction(this.#componentName, actionName, { mode: 'class', data })
			.then((response) => response?.data, (response) => {
				throw readError(response);
			})
		;
	}

	#setTimer(callback: () => void, delay: number): number
	{
		const timer = setTimeout(() => {
			this.#timers.delete(timer);
			callback();
		}, delay);
		this.#timers.add(timer);

		return timer;
	}

	#clearTimer(timer: ?number): void
	{
		if (timer !== null && timer !== undefined)
		{
			clearTimeout(timer);
			this.#timers.delete(timer);
		}
	}
}

function networkError(): BulkError
{
	return { code: 'NETWORK', message: '' };
}

/** The first error of an answer of the action; a failed request or a foreign answer is a network error. */
function readError(response): BulkError
{
	const error = Type.isPlainObject(response) && Type.isArray(response.errors) ? response.errors[0] : null;

	if (
		!Type.isPlainObject(error)
		|| !Type.isStringFilled(error.message)
		|| error.code === TRANSPORT_ERROR_CODE
	)
	{
		return networkError();
	}

	return {
		code: Type.isString(error.code) || Type.isNumber(error.code) ? String(error.code) : '',
		message: error.message,
	};
}

/** The numbers of a done action, null for one still running; an answer of another shape is an error. */
function readOutcome(answer): BulkOutcome | null
{
	if (!Type.isPlainObject(answer))
	{
		throw networkError();
	}

	if (answer.status === 'running')
	{
		return null;
	}

	const total = Number(answer.total);
	const processed = Number(answer.processed);
	const failed = Number(answer.failed);

	if (answer.status !== 'done' || ![total, processed, failed].every((value) => Number.isInteger(value)))
	{
		throw networkError();
	}

	return { total, processed, failed };
}
