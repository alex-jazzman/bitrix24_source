import { type Prepared, type Progress, type Scope } from '../const/types';

export type OperationState = 'idle' | 'preparing' | 'confirming' | 'running' | 'completed' | 'failed' | 'cancelled';

export type OperationSnapshot = {
	state: OperationState;
	scope: Scope | null;
	progress: Progress | null;
	errorCode: string | null;
	canRetry: boolean;
	fullSuccess: boolean;
};

export class Operation
{
	#state: OperationState = 'idle';
	#prepared: Prepared | null = null;
	#progress: Progress | null = null;
	#errorCode: string | null = null;
	#retryStepRef: string | null = null;

	get operationRef(): string | null
	{
		return this.#prepared?.operationRef ?? null;
	}

	get retryStepRef(): string | null
	{
		return this.#retryStepRef;
	}

	getSnapshot(): OperationSnapshot
	{
		return {
			state: this.#state,
			scope: this.#prepared ? { ...this.#prepared.scope } : null,
			progress: this.#progress ? {
				...this.#progress,
				reasons: this.#progress.reasons.map((reason) => ({ ...reason })),
			} : null,
			errorCode: this.#errorCode,
			canRetry: this.#state === 'failed' && this.#retryStepRef !== null,
			fullSuccess: this.#state === 'completed' && this.#progress?.failed === 0
				&& this.#progress?.skipped === 0 && this.#progress?.uncertain !== true,
		};
	}

	reset(): void
	{
		this.#state = 'idle';
		this.#prepared = null;
		this.#progress = null;
		this.#errorCode = null;
		this.#retryStepRef = null;
	}

	beginPreparation(): void
	{
		this.reset();
		this.#state = 'preparing';
	}

	setPrepared(prepared: Prepared): void
	{
		this.#prepared = { ...prepared, scope: { ...prepared.scope } };
		this.#state = 'confirming';
	}

	beginRunning(): void
	{
		this.#state = 'running';
		this.#errorCode = null;
		this.#retryStepRef = null;
	}

	setProgress(progress: Progress): void
	{
		this.#progress = { ...progress, reasons: progress.reasons.map((reason) => ({ ...reason })) };
		this.#state = progress.uncertain ? 'failed' : progress.state;
		this.#retryStepRef = null;
	}

	cancel(uncertain: boolean = false): void
	{
		this.#state = 'cancelled';
		this.#retryStepRef = null;
		this.#progress ??= {
			operationRef: this.operationRef ?? '',
			state: 'running',
			done: false,
			processed: 0,
			deleted: 0,
			skipped: 0,
			failed: 0,
			reasons: [],
		};
		if (uncertain)
		{
			this.#progress.uncertain = true;
		}
	}

	fail(errorCode: string, retryStepRef: string | null = null): void
	{
		this.#state = 'failed';
		this.#errorCode = errorCode;
		this.#retryStepRef = retryStepRef;
	}
}
