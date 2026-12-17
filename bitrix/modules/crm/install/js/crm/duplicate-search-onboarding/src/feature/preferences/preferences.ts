import type { AhaGroupKey, State } from '../../model/state/state';
import { Preference, type PreferenceField } from '../../infrastructure/service/preference/preference';

export class Preferences
{
	#state: State;
	#preference: Preference = new Preference();

	constructor(state: State)
	{
		this.#state = state;
	}

	consumeAha(ahaGroupKey: AhaGroupKey | null): void
	{
		if (!ahaGroupKey || this.#state.hasSeenAha(ahaGroupKey))
		{
			return;
		}

		this.#state.markAhaSeen(ahaGroupKey);
		this.#save('ahaSeen', ahaGroupKey);
	}

	beginTour(): void
	{
		if (this.#state.hasStartedTour())
		{
			return;
		}

		this.#state.markTourStarted();
		this.#save('tourStarted');
	}

	#save(field: PreferenceField, ahaGroupKey?: AhaGroupKey): void
	{
		try
		{
			this.#preference.save(field, ahaGroupKey);
		}
		catch
		{
			// Keep the page state consumed when the transport cannot schedule a write.
		}
	}
}
