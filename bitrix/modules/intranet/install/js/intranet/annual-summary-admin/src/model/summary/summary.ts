import type { SummaryState } from './types';

type Listener = (state: SummaryState) => void;

export class Summary
{
	#state: SummaryState = { status: 'closed', summary: null };
	#listeners = new Set<Listener>();

	subscribe(listener: Listener): () => void
	{
		this.#listeners.add(listener);

		return () => this.#listeners.delete(listener);
	}

	setState(state: SummaryState): void
	{
		this.#state = state;
		this.#listeners.forEach((listener) => listener(this.#state));
	}
}
