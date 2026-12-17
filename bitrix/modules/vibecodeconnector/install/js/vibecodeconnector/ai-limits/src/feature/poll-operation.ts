import { type ResetOutcome, type Scope } from '../const/types';

export type ResetPollStatus = { outcome: ResetOutcome; paused: boolean };
type Port = {
	recover(scope: Scope): Promise<ResetOutcome>;
	retryDelay(scope: Scope): number | null;
};
type Options = {
	port: Port;
	refresh(scope: Scope): Promise<void>;
	onChange(scope: Scope, status: ResetPollStatus): void;
	onTerminal?: (scope: Scope, status: 'success' | 'error') => void;
	now?: () => number;
	schedule?: (callback: () => void, delay: number) => number;
	cancel?: (id: number) => void;
};
type Session = {
	started: number; step: number; timer: number | null;
	outcome: ResetOutcome; paused: boolean; refreshed: boolean; pending?: Promise<ResetOutcome>;
};
const BACKOFF = [2000, 4000, 8000, 15000];
const DURATION = 300_000;

export class PollOperation
{
	#sessions = new Map<Scope, Session>();
	#reportedOperations = new Set<string>();
	#disposed = false;
	#now: () => number;
	#schedule: (callback: () => void, delay: number) => number;
	#cancel: (id: number) => void;

	constructor(private options: Options)
	{
		this.#now = options.now ?? Date.now;
		this.#schedule = options.schedule ?? ((callback, delay) => window.setTimeout(callback, delay));
		this.#cancel = options.cancel ?? ((id) => window.clearTimeout(id));
	}

	watch(scope: Scope, outcome: ResetOutcome): void
	{
		if (this.#disposed)
		{
			return;
		}
		let session = this.#sessions.get(scope);
		if (!session || (terminal(session.outcome) && !sameOperation(session.outcome, outcome)))
		{
			this.stop(session);
			session = {
				started: this.#now(),
				step: 0,
				timer: null,
				outcome,
				paused: false,
				refreshed: false,
			};
			this.#sessions.set(scope, session);
		}
		this.stop(session);
		session = { ...session, timer: null, pending: undefined, outcome: structuredClone(outcome) };
		this.#sessions.set(scope, session);
		void this.accept(scope, session);
	}

	recover(scope: Scope, onRead?: () => void): Promise<ResetOutcome>
	{
		return this.read(scope, onRead);
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#sessions.forEach((session) => this.stop(session));
		this.#sessions.clear();
		this.#reportedOperations.clear();
	}

	private current(scope: Scope, session: Session): boolean
	{
		return !this.#disposed && this.#sessions.get(scope) === session;
	}

	private stop(input?: Session): void
	{
		const session = input;
		if (session?.timer !== null && session?.timer !== undefined)
		{
			this.#cancel(session.timer);
			session.timer = null;
		}
	}

	private emit(scope: Scope, session: Session): void
	{
		if (this.current(scope, session))
		{
			this.options.onChange(scope, structuredClone({ outcome: session.outcome, paused: session.paused }));
		}
	}

	private emitTerminal(scope: Scope, outcome: ResetOutcome): void
	{
		if (!this.options.onTerminal || outcome.kind !== 'operation')
		{
			return;
		}
		const { operationId, state } = outcome.operation;
		const key = `${scope}:${operationId}`;
		if ((state === 'APPLIED' || state === 'REJECTED') && !this.#reportedOperations.has(key))
		{
			this.#reportedOperations.add(key);
			this.options.onTerminal(scope, state === 'APPLIED' ? 'success' : 'error');
		}
	}

	private async accept(scope: Scope, input: Session): Promise<void>
	{
		const session = input;
		if (!this.current(scope, session))
		{
			return;
		}

		if (terminal(session.outcome) || session.outcome.kind === 'unavailable')
		{
			this.stop(session);
			this.emitTerminal(scope, session.outcome);
			this.emit(scope, session);
			if (session.outcome.kind === 'operation' && session.outcome.operation.state === 'APPLIED'
				&& !session.refreshed && this.current(scope, session))
			{
				session.refreshed = true;
				try
				{
					await this.options.refresh(scope);
				}
				catch
				{
					// The next scope read may recover.
				}
			}

			return;
		}
		session.paused ||= this.#now() - session.started >= DURATION;
		this.emit(scope, session);
		if (session.paused || !this.current(scope, session))
		{
			return;
		}
		const hint = this.options.port.retryDelay(scope);
		if (hint === null || !Number.isFinite(hint) || hint < 0)
		{
			session.outcome = { kind: 'unavailable' };
			this.emit(scope, session);

			return;
		}
		const server = session.outcome.kind === 'operation' ? session.outcome.operation.pollAfterMs ?? 0 : 0;
		const delay = Math.max(BACKOFF[Math.min(session.step, BACKOFF.length - 1)], server, hint);
		this.stop(session);
		session.timer = this.#schedule(() => {
			session.timer = null;
			if (!this.current(scope, session))
			{
				return;
			}

			if (this.#now() - session.started >= DURATION)
			{
				session.paused = true;
				this.emit(scope, session);

				return;
			}
			session.step++;
			void this.read(scope);
		}, Math.min(delay, Math.max(0, DURATION - (this.#now() - session.started))));
	}

	private read(scope: Scope, onRead?: () => void): Promise<ResetOutcome>
	{
		if (this.#disposed)
		{
			return Promise.resolve({ kind: 'unavailable' });
		}
		let session = this.#sessions.get(scope);
		if (!session)
		{
			session = {
				started: this.#now(),
				step: 0,
				timer: null,
				outcome: { kind: 'unresolved' },
				paused: false,
				refreshed: false,
			};
			this.#sessions.set(scope, session);
		}

		if (!this.current(scope, session))
		{
			return Promise.resolve({ kind: 'unavailable' });
		}

		if (session.pending)
		{
			return session.pending;
		}
		this.stop(session);
		onRead?.();
		const target = session;
		const task = (async (): Promise<ResetOutcome> => {
			let result: ResetOutcome = { kind: 'unresolved' };
			try
			{
				result = await this.options.port.recover(scope);
			}
			catch
			{
				result = { kind: 'unresolved' };
			}

			if (!this.current(scope, target))
			{
				return { kind: 'unavailable' };
			}
			target.outcome = structuredClone(result);
			await this.accept(scope, target);

			return structuredClone(result);
		})();
		target.pending = task;
		void task.finally(() => {
			if (target.pending === task)
			{
				target.pending = undefined;
			}
		});

		return task;
	}
}

function terminal(outcome: ResetOutcome): boolean
{
	return outcome.kind === 'operation' && outcome.operation.state !== 'PROCESSING';
}

function sameOperation(first: ResetOutcome, second: ResetOutcome): boolean
{
	return first.kind === 'operation' && second.kind === 'operation'
		&& first.operation.operationId === second.operation.operationId;
}
