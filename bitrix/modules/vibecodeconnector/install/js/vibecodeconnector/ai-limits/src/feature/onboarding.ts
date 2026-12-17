import { type LimitsView } from '../const/types';
import { ApiClient } from '../lib/api-client';

export class Onboarding
{
	#seen = false;
	#pending: Promise<{ seen: true }> | null = null;

	constructor(private client = new ApiClient())
	{}

	shouldShow(view: LimitsView): boolean
	{
		return !this.#seen && !this.#pending
			&& view.scope === 'company' && view.ui.eligible && view.ui.isAdmin
			&& view.ui.onboarding.eligible && view.ui.onboarding.seen === false;
	}

	markOnboardingSeen(): Promise<{ seen: true }>
	{
		this.#pending ??= this.client.markOnboardingSeen().then((result) => {
			this.#seen = true;

			return result;
		}).finally(() => {
			this.#pending = null;
		});

		return this.#pending;
	}
}
