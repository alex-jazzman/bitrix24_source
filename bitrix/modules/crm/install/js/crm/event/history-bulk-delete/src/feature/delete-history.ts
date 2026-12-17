import { Type } from 'main.core';

import { type Progress, type Scope, type SelectionMode } from '../const/types';
import { type BulkDeleteService } from '../infrastructure/service/bulk-delete';
import { BulkDeleteError, requireRef } from '../infrastructure/service/mappers';
import { Operation, type OperationSnapshot } from '../model/operation';

type ChangeHandler = (snapshot: OperationSnapshot) => void;

export class DeleteHistory
{
	#renderRef: string;
	#service: Pick<BulkDeleteService, 'select' | 'prepare' | 'start' | 'step' | 'cancel'>;
	#operation: Operation = new Operation();
	#revision: number = 0;
	#handlers: Set<ChangeHandler> = new Set();
	#cancelRequested: boolean = false;
	#inFlight: boolean = false;
	#cancelInFlight: boolean = false;

	constructor(renderRef: string, service: BulkDeleteService)
	{
		this.#renderRef = renderRef;
		this.#service = service;
	}

	getSnapshot(): OperationSnapshot
	{
		return this.#operation.getSnapshot();
	}

	subscribe(handler: ChangeHandler): () => void
	{
		this.#handlers.add(handler);

		return () => {
			this.#handlers.delete(handler);
		};
	}

	async prepareSelection(mode: SelectionMode, ids?: number[]): Promise<Scope>
	{
		if (this.getSnapshot().state === 'running')
		{
			throw new BulkDeleteError('BUSY');
		}

		const revision = ++this.#revision;
		this.#cancelRequested = false;
		this.#operation.beginPreparation();
		this.#notify();
		try
		{
			if (mode === 'explicit' && !Type.isArrayFilled(ids))
			{
				throw new BulkDeleteError('EMPTY_SELECTION');
			}

			const selection = mode === 'filter'
				? await this.#service.select(this.#renderRef, mode)
				: await this.#service.select(this.#renderRef, mode, ids)
			;
			this.#requireCurrent(revision);
			if (selection.scope.count === 0)
			{
				throw new BulkDeleteError('EMPTY_SELECTION');
			}

			let prepared = await this.#service.prepare(selection.selectionRef);
			this.#requireCurrent(revision);
			while (!prepared.done)
			{
				// eslint-disable-next-line no-await-in-loop -- Each request resumes the bounded server snapshot preparation.
				prepared = await this.#service.prepare(prepared.selectionRef);
				this.#requireCurrent(revision);
			}

			if (prepared.scope.count === 0)
			{
				throw new BulkDeleteError('EMPTY_SELECTION');
			}

			this.#operation.setPrepared(prepared);
			this.#notify();

			return { ...prepared.scope };
		}
		catch (error)
		{
			if (revision === this.#revision)
			{
				this.#operation.fail(this.#errorCode(error));
				this.#notify();
			}

			throw error;
		}
	}

	async confirm(): Promise<void>
	{
		if (this.getSnapshot().state !== 'confirming')
		{
			return;
		}

		this.#operation.beginRunning();
		this.#notify();
		if (this.getSnapshot().state !== 'running')
		{
			return;
		}

		const progress = await this.#request(() => this.#service.start(requireRef(this.#operation.operationRef)));
		if (progress)
		{
			await this.#continue(progress);
		}
	}

	cancel(): void
	{
		const state = this.getSnapshot().state;
		if (state === 'running')
		{
			this.#cancelRequested = true;
			if (!this.#inFlight)
			{
				void this.#finishCancellation();
			}
		}
		else if (state === 'preparing' || state === 'confirming')
		{
			this.invalidate();
		}
	}

	invalidate(renderRef: string = this.#renderRef): void
	{
		if (this.getSnapshot().state === 'running')
		{
			return;
		}

		this.#renderRef = renderRef;
		this.#revision++;
		this.#cancelRequested = false;
		this.#operation.reset();
		this.#notify();
	}

	async retry(): Promise<void>
	{
		if (!this.getSnapshot().canRetry)
		{
			return;
		}

		const stepRef = this.#operation.retryStepRef;
		if (!stepRef)
		{
			return;
		}

		this.#operation.beginRunning();
		this.#notify();
		if (this.getSnapshot().state !== 'running')
		{
			return;
		}

		const progress = await this.#step(stepRef);
		if (progress)
		{
			await this.#continue(progress);
		}
	}

	async #continue(progress: Progress): Promise<void>
	{
		let current: Progress | null = progress;
		while (current)
		{
			this.#operation.setProgress(current);
			this.#notify();
			if (this.#cancelRequested && this.getSnapshot().state === 'running')
			{
				// eslint-disable-next-line no-await-in-loop -- Cancellation follows the preceding batch response.
				await this.#finishCancellation();

				return;
			}

			if (this.getSnapshot().state !== 'running')
			{
				return;
			}

			// eslint-disable-next-line no-await-in-loop -- Each step needs the preceding response's opaque reference.
			current = await this.#step(requireRef(current.nextStepRef));
		}
	}

	async #finishCancellation(): Promise<void>
	{
		if (this.#cancelInFlight || this.getSnapshot().state !== 'running')
		{
			return;
		}

		this.#cancelInFlight = true;
		const progress = await this.#request(
			() => this.#service.cancel(requireRef(this.#operation.operationRef)),
		);
		this.#cancelInFlight = false;
		if (progress)
		{
			this.#operation.setProgress(progress);
			this.#notify();
		}
	}

	async #step(stepRef: string): Promise<Progress | null>
	{
		return this.#request(() => this.#service.step(requireRef(this.#operation.operationRef), stepRef), stepRef);
	}

	async #request(action: () => Promise<Progress>, stepRef: string | null = null): Promise<Progress | null>
	{
		this.#inFlight = true;
		try
		{
			const progress = await action();
			this.#inFlight = false;

			return progress;
		}
		catch (error)
		{
			this.#inFlight = false;
			const code = this.#errorCode(error);
			this.#operation.fail(code, code === 'NETWORK_ERROR' ? stepRef : null);
			if (this.#cancelRequested)
			{
				this.#operation.cancel(stepRef !== null && (
					code === 'NETWORK_ERROR' || code === 'INVALID_RESPONSE' || code === 'OPERATION_FAILED'
				));
			}
			this.#notify();

			return null;
		}
	}

	#requireCurrent(revision: number): void
	{
		if (revision !== this.#revision)
		{
			throw new BulkDeleteError('INVALID_CONTEXT');
		}
	}

	#errorCode(error: unknown): string
	{
		if (error instanceof BulkDeleteError)
		{
			return error.code;
		}

		if (Type.isObject(error))
		{
			const transport = error as Record<string, unknown>;
			const nested = Type.isArrayFilled(transport.errors) ? transport.errors[0] : null;
			if (transport.code === 'NETWORK_ERROR'
				|| (Type.isObject(nested)
					&& (nested as Record<string, unknown>).code === 'NETWORK_ERROR'))
			{
				return 'NETWORK_ERROR';
			}
		}

		return 'OPERATION_FAILED';
	}

	#notify(): void
	{
		for (const handler of this.#handlers)
		{
			handler(this.getSnapshot());
		}
	}
}
