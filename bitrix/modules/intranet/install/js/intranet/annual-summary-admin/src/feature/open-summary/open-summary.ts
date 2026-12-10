import { UserSummaryService } from '../../infrastructure/service/user-summary/user-summary';
import { Summary } from '../../model/summary/summary';
import type { SummaryState } from '../../model/summary/types';

export class OpenSummary
{
	#model = new Summary();
	#service = new UserSummaryService();
	#requestId = 0;
	#userId: number | null = null;

	subscribe(listener: (state: SummaryState) => void): () => void
	{
		return this.#model.subscribe(listener);
	}

	open(userId: number): void
	{
		if (!Number.isSafeInteger(userId) || userId <= 0)
		{
			throw new TypeError('A positive user ID is required.');
		}

		this.#userId = userId;
		const requestId = ++this.#requestId;
		this.#model.setState({ status: 'loading', summary: null });
		this.#service.load(userId).then((summary) => {
			if (requestId === this.#requestId)
			{
				this.#model.setState({ status: 'ready', summary });
			}
		}).catch(() => {
			if (requestId === this.#requestId)
			{
				this.#model.setState({ status: 'error', summary: null });
			}
		});
	}

	retry(): void
	{
		if (this.#userId)
		{
			this.open(this.#userId);
		}
	}

	close(): void
	{
		this.#requestId++;
		this.#userId = null;
		this.#model.setState({ status: 'closed', summary: null });
	}
}
