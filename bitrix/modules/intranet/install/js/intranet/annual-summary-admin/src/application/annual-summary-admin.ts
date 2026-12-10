import { OpenSummary } from '../feature/open-summary/open-summary';
import { SummaryPopup } from '../component/popup/popup';

export class AnnualSummaryAdmin
{
	static #instance: AnnualSummaryAdmin;
	#feature = new OpenSummary();
	#popup: SummaryPopup;

	constructor()
	{
		this.#popup = new SummaryPopup({
			onClose: () => this.#feature.close(),
			onRetry: () => this.#feature.retry(),
		});
		this.#feature.subscribe((state) => this.#popup.render(state));
	}

	static open(userId: number): void
	{
		if (!Number.isSafeInteger(userId) || userId <= 0)
		{
			throw new TypeError('A positive user ID is required.');
		}

		if (!this.#instance || this.#instance.#popup.isDestroyed())
		{
			this.#instance = new AnnualSummaryAdmin();
		}

		this.#instance.#feature.open(userId);
	}
}
