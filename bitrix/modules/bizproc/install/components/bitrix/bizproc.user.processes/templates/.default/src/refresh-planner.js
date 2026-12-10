/**
 * The planner of rereading the list: the one place that asks the grid for its current page anew.
 *
 * A reason (the wake of the desktop, pull restored, the tab back after a long absence) is held while
 * anything blocks it - the work the person has begun - and is answered with exactly one reload once
 * the last blocker is gone, however many reasons came meanwhile. A reason that comes while a reload is
 * waiting for its answer is answered once more, strictly after that answer: the reload already sent may
 * have been read before what the reason is about.
 *
 * The list itself may need the page at once (the end of a pass, the answer of a status call): that
 * goes through the planner as well, ignores the blockers as it did before, and stands for every reason
 * waiting at the moment.
 */
export class RefreshPlanner
{
	#reload: () => Promise<mixed>;
	#blockers: Set<string> = new Set();
	#hasReason: boolean = false;
	#isReloading: boolean = false;
	#isReloadNowQueued: boolean = false;

	/**
	 * @param options.reload Asks the grid for its current page; the promise is settled once the grid
	 *   has answered, either way.
	 */
	constructor(options: { reload: () => Promise<mixed> })
	{
		this.#reload = options.reload;
	}

	requestRefresh(): void
	{
		this.#hasReason = true;
		this.#flush();
	}

	reloadNow(): void
	{
		if (this.#isReloading)
		{
			this.#isReloadNowQueued = true;

			return;
		}

		this.#hasReason = false;
		this.#run();
	}

	block(name: string): void
	{
		this.#blockers.add(name);
	}

	unblock(name: string): void
	{
		if (this.#blockers.delete(name))
		{
			this.#flush();
		}
	}

	#flush(): void
	{
		if (!this.#hasReason || this.#isReloading || this.#blockers.size > 0)
		{
			return;
		}

		this.#hasReason = false;
		this.#run();
	}

	#run(): void
	{
		this.#isReloading = true;

		let answer = null;
		try
		{
			answer = Promise.resolve(this.#reload());
		}
		catch (error)
		{
			answer = Promise.reject(error);
		}

		answer
			.catch(() => {
				// a reload the grid failed is still an answer: what waits for it must not wait forever
			})
			.finally(() => {
				this.#isReloading = false;

				if (this.#isReloadNowQueued)
				{
					this.#isReloadNowQueued = false;
					this.reloadNow();

					return;
				}

				this.#flush();
			})
		;
	}
}
