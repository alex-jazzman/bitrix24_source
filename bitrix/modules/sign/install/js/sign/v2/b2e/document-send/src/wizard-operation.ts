import { Api } from 'sign.v2.api';

const REQUEST_NOT_FOUND = 'SIGN_WIZARD_REQUEST_NOT_FOUND';
const COMPOSITION_CHANGED = 'SIGN_WIZARD_COMPOSITION_CHANGED';
const CLIENT_CONNECTION_ERROR = 'SIGN_CLIENT_CONNECTION_ERROR';
const OPERATION_STALE = 'SIGN_WIZARD_OPERATION_STALE';
const DEFAULT_POLL_MAX_INTERVAL_MS = 15_000;

function createStaleOperationError()
{
	return Object.assign(new Error('Wizard operation is no longer active'), { code: OPERATION_STALE });
}

function createRequestId()
{
	if (typeof globalThis.crypto.randomUUID === 'function')
	{
		return globalThis.crypto.randomUUID();
	}

	const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0F) | 0x40;
	bytes[8] = (bytes[8] & 0x3F) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function hasErrorCode(error, code)
{
	return error?.code === code
		|| error?.errors?.some((item) => item.code === code) === true
	;
}

function isDeterministicServerError(error)
{
	return Array.isArray(error?.errors)
		&& error.errors.length > 0
		&& !hasErrorCode(error, CLIENT_CONNECTION_ERROR)
	;
}

function copyInput(input, requestId)
{
	return {
		...input,
		documentIds: [...input.documentIds],
		signers: input.signers.map((selection) => ({ ...selection })),
		recipients: input.recipients.map((selection) => ({ ...selection })),
		deliveryMethods: [...input.deliveryMethods],
		requestId,
	};
}

function createDocumentIdsKey(documentIds)
{
	return [...documentIds].sort((left, right) => left - right).join(':');
}

function createProgressKey(response)
{
	return [
		response.signing.state,
		response.signing.sentCount,
		response.signing.failedCount,
		response.handOut.state,
		response.handOut.issuedCount,
		response.handOut.deliveredCount,
		response.handOut.failedCount,
	].join(':');
}

export class WizardOperation
{
	#api;
	#requestIdFactory;
	#payload = null;
	#requestId = null;
	#documentIdsKey = null;
	#restoredRequestId = null;
	#restoredRequestNotFound = false;
	#response = null;
	#attempted = false;
	#disposed = false;
	#generation = 0;
	#restoreGeneration = 0;
	#inFlight = null;
	#statusThrottleMs;
	#pollMaxIntervalMs;
	#lastStatusAt = 0;
	#now;
	#sleep;

	constructor(options = {})
	{
		this.#api = options.api ?? new Api().wizardRecipients;
		this.#requestIdFactory = options.requestIdFactory ?? createRequestId;
		this.#statusThrottleMs = Math.max(0, options.statusThrottleMs ?? 1000);
		this.#pollMaxIntervalMs = Math.max(
			this.#statusThrottleMs,
			options.pollMaxIntervalMs ?? DEFAULT_POLL_MAX_INTERVAL_MS,
		);
		this.#now = options.now ?? (() => Date.now());
		this.#sleep = options.sleep ?? ((delay) => new Promise((resolve) => {
			setTimeout(resolve, delay);
		}));
	}

	run(input)
	{
		if (this.#disposed)
		{
			return Promise.reject(new Error('Wizard operation is disposed'));
		}

		this.#selectDocumentContext(input.documentIds);

		if (this.#inFlight)
		{
			return this.#inFlight;
		}

		if (!this.#attempted && this.#payload === null)
		{
			this.#requestId = this.#requestIdFactory();
			this.#payload = copyInput(input, this.#requestId);
		}
		const generation = this.#generation;
		this.#inFlight = this.#executeRun(generation).finally(() => {
			if (generation === this.#generation)
			{
				this.#inFlight = null;
			}
		});

		return this.#inFlight;
	}

	refresh()
	{
		if (this.#disposed || !this.#getStatusRequestId())
		{
			return Promise.reject(new Error('Wizard operation is not available'));
		}

		if (this.#inFlight)
		{
			return this.#inFlight;
		}

		if (this.#response && this.#now() - this.#lastStatusAt < this.#statusThrottleMs)
		{
			return Promise.resolve(this.#response);
		}

		const generation = this.#generation;
		this.#inFlight = this.#readStatus(generation).finally(() => {
			if (generation === this.#generation)
			{
				this.#inFlight = null;
			}
		});

		return this.#inFlight;
	}

	async restore(documentIds)
	{
		if (this.#disposed)
		{
			return null;
		}

		this.#selectDocumentContext(documentIds);
		this.#generation += 1;
		this.#inFlight = null;
		const generation = this.#generation;
		const restoreGeneration = ++this.#restoreGeneration;
		const response = await this.#api.findByDocuments([...documentIds]);
		if (!this.#isCurrentRestore(generation, restoreGeneration))
		{
			return null;
		}

		if (response === null)
		{
			return response;
		}

		this.#restoredRequestId = response.requestId;
		this.#restoredRequestNotFound = false;
		this.#response = response;
		this.#attempted = true;

		try
		{
			const statusResponse = await this.#api.status(response.requestId);
			if (!this.#isCurrentRestore(generation, restoreGeneration))
			{
				return null;
			}

			this.#restoredRequestNotFound = false;
			this.#lastStatusAt = this.#now();
			this.#setResponse(statusResponse, generation);

			return statusResponse;
		}
		catch (error)
		{
			if (!this.#isCurrentRestore(generation, restoreGeneration))
			{
				return null;
			}

			if (hasErrorCode(error, REQUEST_NOT_FOUND))
			{
				this.#restoredRequestNotFound = true;

				return response;
			}

			throw error;
		}
	}

	async waitForCompletion(initialResponse, onUpdate, shouldContinue = () => true)
	{
		let response = initialResponse;
		let progressKey = createProgressKey(response);
		let pollIntervalMs = this.#statusThrottleMs;
		this.#assertWaitAvailable(shouldContinue);
		await onUpdate(response);
		this.#assertWaitAvailable(shouldContinue);
		while (!this.#disposed && shouldContinue() && !this.#isTerminal(response))
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#sleep(pollIntervalMs);
			this.#assertWaitAvailable(shouldContinue);
			try
			{
				// eslint-disable-next-line no-await-in-loop
				response = await this.refresh();
			}
			catch (error)
			{
				if (hasErrorCode(error, OPERATION_STALE))
				{
					throw createStaleOperationError();
				}

				throw error;
			}
			const nextProgressKey = createProgressKey(response);
			pollIntervalMs = nextProgressKey === progressKey
				? Math.min(this.#pollMaxIntervalMs, Math.max(this.#statusThrottleMs, pollIntervalMs * 2))
				: this.#statusThrottleMs
			;
			progressKey = nextProgressKey;
			this.#assertWaitAvailable(shouldContinue);
			// eslint-disable-next-line no-await-in-loop
			await onUpdate(response);
			this.#assertWaitAvailable(shouldContinue);
		}

		return response;
	}

	dispose()
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#generation += 1;
		this.#restoreGeneration += 1;
		this.#inFlight = null;
	}

	getResponse()
	{
		return this.#response;
	}

	async #executeRun(generation)
	{
		try
		{
			if (this.#restoredRequestNotFound)
			{
				this.#restoredRequestId = null;
				this.#restoredRequestNotFound = false;
			}
			else if (this.#attempted)
			{
				const statusResponse = await this.#readAttemptedStatus(generation);
				if (statusResponse)
				{
					return statusResponse;
				}
			}

			if (this.#payload === null)
			{
				throw new Error('Wizard operation payload is not available');
			}

			this.#attempted = true;
			const response = await this.#api.run(this.#payload);
			if (!this.#isCurrent(generation))
			{
				throw createStaleOperationError();
			}

			this.#restoredRequestId = null;
			this.#restoredRequestNotFound = false;
			this.#setResponse(response, generation);

			return response;
		}
		catch (error)
		{
			if (
				this.#isCurrent(generation)
				&& (hasErrorCode(error, COMPOSITION_CHANGED) || isDeterministicServerError(error))
			)
			{
				this.#resetAttempt();
			}

			throw error;
		}
	}

	async #readAttemptedStatus(generation)
	{
		if (!this.#attempted)
		{
			return null;
		}

		try
		{
			return await this.#readStatus(generation);
		}
		catch (error)
		{
			if (!hasErrorCode(error, REQUEST_NOT_FOUND))
			{
				throw error;
			}

			if (this.#isCurrent(generation))
			{
				this.#restoredRequestId = null;
			}

			return null;
		}
	}

	async #readStatus(generation)
	{
		const response = await this.#api.status(this.#getStatusRequestId());
		if (!this.#isCurrent(generation))
		{
			throw createStaleOperationError();
		}

		this.#restoredRequestNotFound = false;
		this.#lastStatusAt = this.#now();
		this.#setResponse(response, generation);

		return response;
	}

	#getStatusRequestId()
	{
		return this.#restoredRequestId ?? this.#requestId;
	}

	#selectDocumentContext(documentIds)
	{
		const documentIdsKey = createDocumentIdsKey(documentIds);
		if (this.#documentIdsKey !== null && documentIdsKey !== this.#documentIdsKey)
		{
			this.#generation += 1;
			this.#restoreGeneration += 1;
			this.#inFlight = null;
			this.#payload = null;
			this.#requestId = null;
			this.#restoredRequestId = null;
			this.#restoredRequestNotFound = false;
			this.#response = null;
			this.#attempted = false;
			this.#lastStatusAt = 0;
		}

		this.#documentIdsKey = documentIdsKey;
	}

	#resetAttempt()
	{
		this.#payload = null;
		this.#requestId = null;
		this.#restoredRequestId = null;
		this.#restoredRequestNotFound = false;
		this.#response = null;
		this.#attempted = false;
		this.#lastStatusAt = 0;
	}

	#setResponse(response, generation)
	{
		if (this.#isCurrent(generation))
		{
			this.#response = response;
		}
	}

	#isCurrent(generation)
	{
		return !this.#disposed && generation === this.#generation;
	}

	#isCurrentRestore(generation, restoreGeneration)
	{
		return this.#isCurrent(generation) && restoreGeneration === this.#restoreGeneration;
	}

	#isTerminal(response)
	{
		const terminal = new Set(['done', 'error', 'skipped']);

		return terminal.has(response.signing.state) && terminal.has(response.handOut.state);
	}

	#assertWaitAvailable(shouldContinue)
	{
		if (this.#disposed || !shouldContinue())
		{
			throw createStaleOperationError();
		}
	}
}
