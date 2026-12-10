import { Event } from 'main.core';

/**
 * The pause between attempts of one reconciliation: the retry delay, or until the page is shown again
 * when it is hidden. Cancelling the reconciliation ends the pause at once.
 */
export class ReconciliationWait
{
	attempts = 0;
	cancelled = false;
	#retryTimeout = null;
	#visibilityHandler = null;
	#resume = null;

	cancel()
	{
		this.cancelled = true;
		if (this.#resume)
		{
			this.#resume();
		}
		else
		{
			this.cleanup();
		}
	}

	/**
	 * @param {number} delay
	 * @returns {Promise}
	 */
	pause(delay)
	{
		return new Promise((resolve) => {
			const resume = () => {
				if (this.#resume !== resume)
				{
					return;
				}

				this.cleanup();
				resolve();
			};
			this.#resume = resume;
			if (document.hidden)
			{
				this.#visibilityHandler = () => {
					if (!document.hidden)
					{
						resume();
					}
				};
				Event.bind(document, 'visibilitychange', this.#visibilityHandler);
			}
			else
			{
				this.#retryTimeout = setTimeout(resume, delay);
			}
		});
	}

	cleanup()
	{
		if (this.#retryTimeout !== null)
		{
			clearTimeout(this.#retryTimeout);
			this.#retryTimeout = null;
		}

		if (this.#visibilityHandler !== null)
		{
			Event.unbind(document, 'visibilitychange', this.#visibilityHandler);
			this.#visibilityHandler = null;
		}

		this.#resume = null;
	}
}
