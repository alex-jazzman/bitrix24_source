export class SaveQueue
{
	#save;
	#processing = new Map();
	#pending = new Map();
	#drains = new Map();
	#terminalErrors = new Map();

	constructor(save)
	{
		this.#save = save;
	}

	enqueue(taskId, args)
	{
		return new Promise((resolve, reject) => {
			const waiter = { resolve, reject };
			if (this.#processing.has(taskId))
			{
				const pending = this.#pending.get(taskId);
				if (pending)
				{
					pending.arguments = args;
					pending.waiters.push(waiter);
				}
				else
				{
					this.#pending.set(taskId, { arguments: args, waiters: [waiter] });
				}

				return;
			}

			this.#drains.set(taskId, this.#createDrain());
			this.#start(taskId, args, [waiter]);
		});
	}

	hasPending(taskId)
	{
		return this.#processing.has(taskId) || this.#pending.has(taskId);
	}

	hasTail(taskId)
	{
		return this.#pending.has(taskId);
	}

	getTaskIds()
	{
		return [...new Set([
			...this.#processing.keys(),
			...this.#pending.keys(),
		])];
	}

	async wait(taskId, rejectOnError = false)
	{
		const drain = this.#drains.get(taskId);
		if (!drain)
		{
			if (rejectOnError && this.#terminalErrors.has(taskId))
			{
				throw this.#terminalErrors.get(taskId);
			}

			return;
		}

		const errors = await drain.promise;
		if (rejectOnError && errors.length > 0)
		{
			throw errors[0];
		}
	}

	clearTerminalError(taskId)
	{
		this.#terminalErrors.delete(taskId);
	}

	clear(taskId)
	{
		const error = new Error(`Checklist save queue for ${taskId} was cleared`);
		const processing = this.#processing.get(taskId);
		const pending = this.#pending.get(taskId);

		processing?.waiters.forEach(({ reject }) => reject(error));
		pending?.waiters.forEach(({ reject }) => reject(error));

		this.#processing.delete(taskId);
		this.#pending.delete(taskId);
		this.#finishDrain(taskId, error);
	}

	#createDrain()
	{
		let drainResolve = () => null;
		const promise = new Promise((resolve) => {
			drainResolve = resolve;
		});

		return { promise, resolve: drainResolve, errors: [] };
	}

	#finishDrain(taskId, error)
	{
		const drain = this.#drains.get(taskId);
		if (!drain)
		{
			return;
		}

		if (error)
		{
			drain.errors.push(error);
		}

		if (drain.errors.length > 0)
		{
			this.#terminalErrors.set(taskId, drain.errors[0]);
		}

		this.#drains.delete(taskId);
		drain.resolve(drain.errors);
	}

	#start(taskId, args, waiters)
	{
		const promise = this.#runSave(taskId, args);
		this.#processing.set(taskId, { promise, waiters });

		void promise
			.then((result) => {
				if (this.#processing.get(taskId)?.promise !== promise)
				{
					return;
				}

				const pending = this.#pending.get(taskId);
				if (pending)
				{
					// An intermediate response is not applied while a tail is queued, so its callers
					// must settle with the write that does apply the result, not with this one.
					pending.waiters = [...waiters, ...pending.waiters];

					return;
				}

				const drain = this.#drains.get(taskId);
				if (drain)
				{
					drain.errors.length = 0;
				}

				waiters.forEach(({ resolve }) => resolve(result));
			})
			.catch((error) => {
				if (this.#processing.get(taskId)?.promise !== promise)
				{
					return;
				}

				this.#drains.get(taskId)?.errors.push(error);
				waiters.forEach(({ reject }) => reject(error));
			})
			.finally(() => {
				const processing = this.#processing.get(taskId);
				if (processing?.promise !== promise)
				{
					return;
				}

				const pending = this.#pending.get(taskId);
				this.#pending.delete(taskId);

				if (pending)
				{
					this.#start(taskId, pending.arguments, pending.waiters);

					return;
				}

				this.#processing.delete(taskId);
				this.#finishDrain(taskId);
			})
		;
	}

	#runSave(taskId, args)
	{
		try
		{
			return this.#save(taskId, args);
		}
		catch (error)
		{
			return Promise.reject(error);
		}
	}
}
