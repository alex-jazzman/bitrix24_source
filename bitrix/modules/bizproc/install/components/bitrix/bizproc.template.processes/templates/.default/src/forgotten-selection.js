export type AllState = 'none' | 'some' | 'all';

/**
 * The checks of the rows loaded into the list of the forgotten processes. The rows are kept in the order
 * of loading; a row loaded again is not added twice. Only a loaded row may be checked. Every change is told
 * to the listeners, which redraw the checks from the model.
 */
export class ForgottenSelection
{
	#rows: string[] = [];
	#loaded: Set<string> = new Set();
	#checked: Set<string> = new Set();
	#listeners: Set<() => void> = new Set();

	/** New rows come unchecked; the checks of the rows loaded before stay as they are. */
	addRows(workflowIds: string[]): void
	{
		workflowIds.forEach((workflowId) => {
			if (!this.#loaded.has(workflowId))
			{
				this.#loaded.add(workflowId);
				this.#rows.push(workflowId);
			}
		});

		this.#notify();
	}

	clear(): void
	{
		this.#rows = [];
		this.#loaded.clear();
		this.#checked.clear();

		this.#notify();
	}

	toggle(workflowId: string, checked: boolean): void
	{
		if (checked && this.#loaded.has(workflowId))
		{
			this.#checked.add(workflowId);
		}
		else
		{
			this.#checked.delete(workflowId);
		}

		this.#notify();
	}

	setAll(checked: boolean): void
	{
		this.#checked = checked ? new Set(this.#rows) : new Set();

		this.#notify();
	}

	has(workflowId: string): boolean
	{
		return this.#checked.has(workflowId);
	}

	getCount(): number
	{
		return this.#checked.size;
	}

	/** The checked rows in the order of loading. */
	getIds(): string[]
	{
		return this.#rows.filter((workflowId) => this.#checked.has(workflowId));
	}

	getAllState(): AllState
	{
		if (this.#checked.size === 0)
		{
			return 'none';
		}

		return this.#checked.size === this.#rows.length ? 'all' : 'some';
	}

	/** Checks the given rows that are loaded and skips the rest: the checks kept over a reload of the list. */
	checkLoaded(workflowIds: string[]): void
	{
		workflowIds.forEach((workflowId) => {
			if (this.#loaded.has(workflowId))
			{
				this.#checked.add(workflowId);
			}
		});

		this.#notify();
	}

	/** Answers the function that takes the listener off. */
	subscribe(listener: () => void): () => void
	{
		this.#listeners.add(listener);

		return () => {
			this.#listeners.delete(listener);
		};
	}

	#notify(): void
	{
		this.#listeners.forEach((listener) => listener());
	}
}
