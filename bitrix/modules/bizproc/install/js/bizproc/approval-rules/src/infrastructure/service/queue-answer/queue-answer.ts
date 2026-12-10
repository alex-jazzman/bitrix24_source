import { Type } from 'main.core';
import { PullClient } from 'pull.client';

import { BackendError } from '../backend/backend';

/**
 * The half of a question to the model that does not travel over http. The question goes into the queue
 * of the `ai` module, the action answers with the hash of the job it went into, and the answer itself
 * arrives on the pull channel of that module - the events `onQueueJobExecute` and `onQueueJobFail`
 * with that very hash, the ones the client `ai.engine` reads too.
 *
 * The channel is listened to before the question is sent, so an answer that outruns the http response
 * is kept until the hash is known. Nobody is made to wait forever: the waiting ends by the timeout or
 * by the caller, and an ended waiting leaves neither a subscription nor a timer behind.
 */

const AI_MODULE_ID = 'ai';

/** Said to nobody: the employee is told that the drafting failed, not why the page lacks a client. */
const NO_PULL_CLIENT = 'pull client is not loaded';

/** the code a failed job of the queue is refused with, so the refusal has a name of its own */
const QUEUE_JOB_FAILED = 'QUEUE_JOB_FAILED';

/** long enough for the model to read a long description, short enough not to leave the employee hanging */
export const QUEUE_ANSWER_TIMEOUT = 120 * 1000;

const QUEUE_COMMAND = {
	EXECUTE: 'onQueueJobExecute',
	FAIL: 'onQueueJobFail',
};

/** What the event of the queue carries: the job it is about, the answer of the model and a refusal. */
type QueueEventParams = {
	hash?: string,
	data?: unknown,
	error?: unknown,
};

type QueueEvent = {
	command: string,
	params: QueueEventParams,
};

/** The waiting was stopped by the employee: nothing went wrong, and nothing is said to them about it. */
export class QueueCancelledError extends Error
{
	constructor()
	{
		super('');
		this.name = 'QueueCancelledError';
	}
}

/**
 * The client of the portal, if the page has one. The events of the queue arrive through it, so a page
 * without it can be waited on forever - and is not waited on at all.
 */
function pullClient(): PullClient | null
{
	const client = (globalThis as { BX?: { PULL?: unknown } }).BX?.PULL;

	return client instanceof PullClient ? client : null;
}

function readError(error: unknown): string
{
	const message = Type.isPlainObject(error) ? (error as { message?: unknown }).message : error;

	return Type.isString(message) ? (message as string) : '';
}

export type QueueWaiting = {
	/** the answer of the job with this hash, whether it arrived before the hash was known or after */
	answerOf: (hash: string) => Promise<unknown>,
	cancel: () => void,
};

/**
 * Starts listening to the queue before there is a hash to listen for. Until the hash is known every
 * event is kept; once it is, the kept ones are searched for it and dropped. The channel is shared, so
 * a job of somebody else - another tab of the same employee, another feature of the portal - is left
 * to whoever asked for it.
 */
export function waitForQueueAnswer(timeout: number = QUEUE_ANSWER_TIMEOUT): QueueWaiting
{
	const client = pullClient();
	if (client === null)
	{
		return {
			answerOf: (): Promise<unknown> => Promise.reject(new Error(NO_PULL_CLIENT)),
			cancel: (): void => {},
		};
	}

	let hash: string | null = null;
	let finished = false;
	const early: QueueEvent[] = [];
	const subscriptions: Array<() => void> = [];
	let timer: ReturnType<typeof setTimeout> | null = null;

	const settlers: { resolve: (data: unknown) => void, reject: (error: Error) => void } = {
		resolve: () => {},
		reject: () => {},
	};
	const answer = new Promise<unknown>((resolve, reject) => {
		settlers.resolve = resolve;
		settlers.reject = reject;
	});
	// the answer may be never asked for: the http request failed and the waiting was just stopped
	answer.catch(() => {});

	const finish = (): void => {
		finished = true;
		if (timer !== null)
		{
			clearTimeout(timer);
			timer = null;
		}
		subscriptions.forEach((unsubscribe: () => void) => unsubscribe());
		subscriptions.length = 0;
		early.length = 0;
	};

	const settle = ({ command, params }: QueueEvent): void => {
		finish();
		if (command === QUEUE_COMMAND.EXECUTE)
		{
			settlers.resolve(params?.data);

			return;
		}

		settlers.reject(new BackendError([{ code: QUEUE_JOB_FAILED, message: readError(params?.error) }]));
	};

	const isOwnJob = ({ params }: QueueEvent): boolean => String(params?.hash ?? '') === hash;

	const receive = (event: QueueEvent): void => {
		if (finished)
		{
			return;
		}

		if (hash === null)
		{
			early.push(event);
		}
		else if (isOwnJob(event))
		{
			settle(event);
		}
	};

	timer = setTimeout((): void => {
		finish();
		settlers.reject(new Error(`no answer from the queue in ${timeout} ms`));
	}, timeout);

	Object.values(QUEUE_COMMAND).forEach((command: string): void => {
		subscriptions.push(
			client.subscribe({
				moduleId: AI_MODULE_ID,
				command,
				callback: (params: QueueEventParams): void => receive({ command, params }),
			}) as () => void,
		);
	});

	return {
		answerOf: (jobHash: string): Promise<unknown> => {
			hash = jobHash;
			const own = early.find((event: QueueEvent) => isOwnJob(event));
			early.length = 0;
			if (own && !finished)
			{
				settle(own);
			}

			return answer;
		},
		cancel: (): void => {
			if (!finished)
			{
				finish();
				settlers.reject(new QueueCancelledError());
			}
		},
	};
}
